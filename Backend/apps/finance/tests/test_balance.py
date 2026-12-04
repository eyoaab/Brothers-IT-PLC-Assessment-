from decimal import Decimal

from apps.core.testing import (
    ApiTestCase,
    buy_online,
    make_event,
    make_organizer,
    make_pos_account,
    make_ticket_type,
    make_user,
    sell_at_pos,
)
from apps.finance.models import FinancialTransaction, PlatformSettings
from apps.finance.selectors import get_organizer_balance
from apps.finance.services import calculate_platform_fee


def configure_fees(percent: str, fixed: str = "0.00") -> None:
    platform = PlatformSettings.load()
    platform.platform_fee_percent = Decimal(percent)
    platform.platform_fee_fixed = Decimal(fixed)
    platform.save()


class PlatformFeeTests(ApiTestCase):
    def test_fee_is_percentage_plus_fixed_per_ticket(self):
        platform = PlatformSettings(platform_fee_percent=Decimal("5.00"), platform_fee_fixed=Decimal("2.00"))

        fee = calculate_platform_fee(gross=Decimal("300.00"), ticket_count=3, platform=platform)

        self.assertEqual(fee, Decimal("21.00"))  # 15.00 + 3 x 2.00

    def test_fee_is_rounded_to_cents_and_never_exceeds_gross(self):
        platform = PlatformSettings(platform_fee_percent=Decimal("7.50"), platform_fee_fixed=Decimal("50.00"))

        self.assertEqual(
            calculate_platform_fee(gross=Decimal("33.33"), ticket_count=1, platform=platform),
            Decimal("33.33"),
        )
        platform.platform_fee_fixed = Decimal("0")
        self.assertEqual(
            calculate_platform_fee(gross=Decimal("33.33"), ticket_count=1, platform=platform), Decimal("2.50")
        )


class OrganizerBalanceTests(ApiTestCase):
    def setUp(self):
        configure_fees("10.00", "1.00")
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event, price="100.00")
        self.desk = make_pos_account(self.organizer, events=[self.event])

    def test_balance_combines_online_and_pos_sales_minus_fees(self):
        buy_online(make_user(), self.ticket_type, 2)  # 200.00, fee 20 + 2 = 22
        sell_at_pos(self.desk, self.ticket_type, 1)  # 100.00, fee 10 + 1 = 11

        response = self.client_for(self.organizer.user).get("/api/organizer/balance/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["gross_revenue"], "300.00")
        self.assertEqual(body["platform_fees"], "33.00")
        self.assertEqual(body["net_income"], "267.00")
        self.assertEqual(body["available_balance"], "267.00")
        self.assertEqual(body["currency"], "ETB")

    def test_changing_fees_does_not_rewrite_past_earnings(self):
        buy_online(make_user(), self.ticket_type, 1)
        configure_fees("50.00")

        balance = get_organizer_balance(self.organizer)

        self.assertEqual(balance.platform_fees, Decimal("11.00"))

    def test_unpaid_bookings_do_not_count(self):
        from apps.bookings.services import create_online_booking
        from apps.core.testing import line

        create_online_booking(customer=make_user(), event_id=self.event.pk, lines=[line(self.ticket_type)])

        self.assertEqual(get_organizer_balance(self.organizer).gross_revenue, Decimal("0"))

    def test_organizers_only_see_their_own_finances(self):
        buy_online(make_user(), self.ticket_type, 1)
        rival = make_organizer()

        balance = self.client_for(rival.user).get("/api/organizer/balance/").json()
        ledger = self.client_for(rival.user).get("/api/organizer/transactions/").json()["results"]

        self.assertEqual(balance["gross_revenue"], "0.00")
        self.assertEqual(ledger, [])

    def test_ledger_entries_are_immutable(self):
        buy_online(make_user(), self.ticket_type, 1)
        entry = FinancialTransaction.objects.first()

        entry.amount = Decimal("1000000.00")
        with self.assertRaises(RuntimeError):
            entry.save()
        with self.assertRaises(RuntimeError):
            entry.delete()

    def test_admin_sees_every_organizers_balance(self):
        buy_online(make_user(), self.ticket_type, 1)
        make_organizer()

        response = self.client_for(make_user("admin")).get("/api/admin/organizer-balances/")

        rows = {row["organizer_id"]: row for row in response.json()["results"]}
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[self.organizer.pk]["net_income"], "89.00")
