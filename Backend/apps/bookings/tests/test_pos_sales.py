from apps.accounts.models import Role
from apps.bookings.models import Booking, BookingStatus, PaymentMethod, PaymentStatus, SalesChannel
from apps.core.testing import (
    ApiTestCase,
    make_event,
    make_organizer,
    make_pos_account,
    make_ticket_type,
    make_user,
    sell_at_pos,
)
from apps.finance.models import FinancialTransaction


class PointOfSaleTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.unassigned_event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event, price="200.00", quantity=20)
        self.desk = make_pos_account(self.organizer, events=[self.event])
        self.client = self.client_for(self.desk.user)

    def sell(self, event=None, ticket_type=None, quantity=2, **extra):
        payload = {
            "event": (event or self.event).pk,
            "items": [{"ticket_type": (ticket_type or self.ticket_type).pk, "quantity": quantity}],
            "customer_name": "Walk-in Customer",
            **extra,
        }
        return self.client.post("/api/pos/sales/", payload, format="json")

    def test_cash_sale_is_confirmed_ticketed_and_attributed_to_the_desk(self):
        response = self.sell(quantity=3, total_amount="0.01")

        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertEqual(body["total_amount"], "600.00")
        self.assertEqual(body["channel"], SalesChannel.POINT_OF_SALE)
        self.assertEqual(body["status"], BookingStatus.CONFIRMED)
        self.assertEqual(len(body["tickets"]), 3)
        booking = Booking.objects.get(pk=body["id"])
        self.assertEqual(booking.point_of_sale, self.desk)
        payment = booking.payments.get()
        self.assertEqual((payment.method, payment.status), (PaymentMethod.CASH, PaymentStatus.SUCCEEDED))
        self.assertEqual(payment.recorded_by, self.desk.user)
        self.assertEqual(FinancialTransaction.objects.filter(booking=booking).count(), 2)
        self.ticket_type.refresh_from_db()
        self.assertEqual(self.ticket_type.quantity_sold, 3)

    def test_cash_sales_are_never_recorded_as_online_payments(self):
        self.sell()

        self.assertFalse(Booking.objects.filter(channel=SalesChannel.ONLINE).exists())
        self.assertFalse(
            Booking.objects.filter(
                payments__method=PaymentMethod.ONLINE, channel=SalesChannel.POINT_OF_SALE
            ).exists()
        )

    def test_cannot_sell_for_an_unassigned_event(self):
        other_type = make_ticket_type(self.unassigned_event)

        response = self.sell(event=self.unassigned_event, ticket_type=other_type)

        self.assertError(response, 403, "event_not_assigned")
        self.assertFalse(Booking.objects.exists())

    def test_cannot_oversell_at_the_counter(self):
        self.ticket_type.quantity_sold = 19
        self.ticket_type.save()

        self.assertError(self.sell(quantity=2), 409, "insufficient_inventory")

    def test_desk_sees_only_its_own_sales(self):
        other_desk = make_pos_account(self.organizer, events=[self.event])
        mine = sell_at_pos(self.desk, self.ticket_type)
        sell_at_pos(other_desk, self.ticket_type)

        response = self.client.get("/api/pos/sales/")

        self.assertEqual([sale["id"] for sale in response.json()["results"]], [mine.pk])
        self.assertEqual(self.client.get(f"/api/bookings/{mine.pk}/").status_code, 200)

    def test_desk_lists_only_assigned_published_events(self):
        response = self.client.get("/api/pos/events/")

        self.assertEqual([event["id"] for event in response.json()["results"]], [self.event.pk])
        self.assertEqual(response.json()["results"][0]["ticket_types"][0]["price"], "200.00")

    def test_desk_cannot_access_financial_reports_or_payouts(self):
        for url in ["/api/organizer/balance/", "/api/organizer/payouts/", "/api/admin/payouts/"]:
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_organizer_sees_pos_sales_of_their_events_only(self):
        sale = sell_at_pos(self.desk, self.ticket_type)
        stranger = make_organizer()

        own = self.client_for(self.organizer.user).get("/api/pos/sales/").json()["results"]
        other = self.client_for(stranger.user).get("/api/pos/sales/").json()["results"]

        self.assertEqual([row["id"] for row in own], [sale.pk])
        self.assertEqual(other, [])

    def test_deactivated_desk_is_locked_out(self):
        self.desk.user.is_active = False
        self.desk.user.save()

        login = self.client_for(None).post(
            "/api/auth/login/", {"email": self.desk.user.email, "password": "Str0ng-Test-Pass!"}
        )

        self.assertEqual(login.status_code, 401)


class StaffAccountManagementTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.client = self.client_for(self.organizer.user)

    def test_organizer_creates_pos_account_assigned_to_own_event(self):
        response = self.client.post(
            "/api/organizer/pos-accounts/",
            {
                "email": "desk@example.test",
                "password": "Desk-Pass-123!",
                "display_name": "Gate A",
                "events": [self.event.pk],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["events"], [self.event.pk])
        login = self.client_for(None).post(
            "/api/auth/login/", {"email": "desk@example.test", "password": "Desk-Pass-123!"}
        )
        self.assertEqual(login.json()["user"]["role"], Role.POINT_OF_SALE)

    def test_cannot_assign_another_organizers_event(self):
        foreign_event = make_event(make_organizer())

        response = self.client.post(
            "/api/organizer/scanner-accounts/",
            {
                "email": "gate@example.test",
                "password": "Gate-Pass-123!",
                "display_name": "Gate",
                "events": [foreign_event.pk],
            },
            format="json",
        )

        self.assertError(response, 400, "validation_error")
        self.assertIn("events", response.json()["error"]["details"])

    def test_organizer_cannot_see_another_organizers_staff(self):
        foreign_desk = make_pos_account(make_organizer())

        response = self.client.get(f"/api/organizer/pos-accounts/{foreign_desk.pk}/")

        self.assertEqual(response.status_code, 404)

    def test_organizer_can_deactivate_a_desk(self):
        desk = make_pos_account(self.organizer, events=[self.event])

        response = self.client.patch(
            f"/api/organizer/pos-accounts/{desk.pk}/", {"is_active": False}, format="json"
        )

        self.assertEqual(response.status_code, 200, response.content)
        desk.user.refresh_from_db()
        self.assertFalse(desk.user.is_active)

    def test_attendee_cannot_create_staff_accounts(self):
        response = self.client_for(make_user()).post("/api/organizer/pos-accounts/", {}, format="json")

        self.assertEqual(response.status_code, 403)

    def test_password_reset_by_organizer_ends_the_desks_sessions(self):
        desk = make_pos_account(self.organizer, events=[self.event])
        tokens = (
            self.client_for(None)
            .post("/api/auth/login/", {"email": desk.user.email, "password": "Str0ng-Test-Pass!"})
            .json()
        )

        self.client.patch(
            f"/api/organizer/pos-accounts/{desk.pk}/", {"password": "N3w-Desk-Pass!"}, format="json"
        )

        refresh = self.client_for(None).post("/api/auth/refresh/", {"refresh": tokens["refresh"]})
        self.assertEqual(refresh.status_code, 401)
