from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from apps.accounts.models import Role
from apps.bookings.models import Booking
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    make_event,
    make_organizer,
    make_payout_account,
    make_pos_account,
    make_scanner_account,
    make_ticket_type,
    make_user,
    sell_at_pos,
)
from apps.finance import services as finance_services
from apps.finance.models import PlatformSettings
from apps.tickets.services import check_in_ticket


class DashboardTests(ApiTestCase):
    def setUp(self):
        platform = PlatformSettings.load()
        platform.platform_fee_percent = Decimal("10.00")
        platform.platform_fee_fixed = Decimal("0")
        platform.minimum_payout_amount = Decimal("10.00")
        platform.save()

        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event, price="100.00")
        self.desk = make_pos_account(self.organizer, events=[self.event])
        self.scanner = make_scanner_account(self.organizer, events=[self.event])
        self.attendee = make_user()

        online = buy_online(self.attendee, self.ticket_type, 2)
        sell_at_pos(self.desk, self.ticket_type, 1)
        check_in_ticket(scanner=self.scanner, code=online.tickets.first().qr_token)
        self.payout = finance_services.request_payout(
            organizer=self.organizer,
            payout_account=make_payout_account(self.organizer),
            amount=Decimal("50.00"),
        )
        # Another organizer's activity must not leak into this organizer's figures.
        other_type = make_ticket_type(make_event(make_organizer()), price="1000.00")
        buy_online(make_user(), other_type, 1)

    def get(self, user):
        response = self.client_for(user).get("/api/dashboard/")
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_organizer_dashboard(self):
        data = self.get(self.organizer.user)

        self.assertEqual(data["role"], Role.ORGANIZER)
        self.assertEqual(data["events"]["total"], 1)
        self.assertEqual(data["tickets_sold"], 3)
        self.assertEqual(data["tickets_checked_in"], 1)
        self.assertEqual(data["online_sales"], {"bookings": 1, "tickets": 2, "amount": "200.00"})
        self.assertEqual(data["pos_sales"], {"bookings": 1, "tickets": 1, "amount": "100.00"})
        self.assertEqual(data["gross_revenue"], "300.00")
        self.assertEqual(data["platform_fees"], "30.00")
        self.assertEqual(data["net_income"], "270.00")
        self.assertEqual(data["payouts"]["pending"], {"count": 1, "amount": "50.00"})
        self.assertEqual(data["available_balance"], "220.00")

    def test_admin_dashboard(self):
        data = self.get(make_user(Role.ADMIN))

        self.assertEqual(data["organizers"]["total"], 2)
        self.assertEqual(data["events"]["total"], 2)
        self.assertEqual(data["tickets_sold"], 4)
        self.assertEqual(data["online_sales"]["amount"], "1200.00")
        self.assertEqual(data["pos_sales"]["amount"], "100.00")
        self.assertEqual(data["total_revenue"], "1300.00")
        self.assertEqual(data["total_platform_fees"], "130.00")
        self.assertEqual(data["payouts"]["pending"]["count"], 1)

    def test_other_roles_get_their_own_dashboards(self):
        self.assertEqual(self.get(self.attendee)["tickets"], 2)
        self.assertEqual(self.get(self.desk.user)["sales_total"]["tickets"], 1)
        self.assertEqual(self.get(self.scanner.user)["check_ins_total"], 1)

    def test_event_statistics_are_owner_only(self):
        url = f"/api/events/{self.event.pk}/stats/"

        own = self.client_for(self.organizer.user).get(url)
        rival = self.client_for(make_organizer().user).get(url)

        self.assertEqual(own.status_code, 200)
        self.assertEqual(own.json()["tickets_sold"], 3)
        self.assertEqual(own.json()["ticket_types"][0]["checked_in"], 1)
        self.assertEqual(own.json()["gross_revenue"], "300.00")
        self.assertEqual(rival.status_code, 404)

    def test_sales_trend_has_one_entry_per_week_with_this_weeks_sales_last(self):
        trend = self.get(self.organizer.user)["sales_trend"]

        self.assertEqual(len(trend), 12)
        self.assertEqual(trend[-1]["online"], "200.00")
        self.assertEqual(trend[-1]["pos"], "100.00")
        self.assertEqual(trend[-1]["bookings"], 2)
        self.assertTrue(all(week["online"] == "0.00" for week in trend[:-1]))

    def test_older_sales_land_in_their_own_week(self):
        Booking.objects.filter(event=self.event, channel="pos").update(
            confirmed_at=timezone.now() - timedelta(weeks=3)
        )
        trend = self.get(self.organizer.user)["sales_trend"]

        self.assertEqual(trend[-1]["pos"], "0.00")
        self.assertEqual(trend[-4]["pos"], "100.00")

    def test_admin_and_pos_trends_and_scanner_check_ins(self):
        admin = make_user(Role.ADMIN)
        self.assertEqual(self.get(admin)["sales_trend"][-1]["online"], "1200.00")
        self.assertEqual(self.get(self.desk.user)["sales_trend"][-1]["pos"], "100.00")

        check_ins = self.get(self.scanner.user)["check_in_trend"]
        self.assertEqual(len(check_ins), 14)
        self.assertEqual(check_ins[-1]["check_ins"], 1)
