from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus, Payment, PaymentMethod, PaymentStatus, SalesChannel
from apps.core.testing import ApiTestCase, make_event, make_organizer, make_ticket_type, make_user
from apps.events.models import EventStatus
from apps.finance.models import FinancialTransaction, TransactionType
from apps.tickets.models import Ticket


class OnlineBookingTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.regular = make_ticket_type(
            self.event, price="150.00", quantity=10, max_per_purchase=4, name="Regular"
        )
        self.vip = make_ticket_type(self.event, price="499.99", quantity=5, max_per_purchase=4, name="VIP")
        self.attendee = make_user()
        self.client = self.client_for(self.attendee)

    def book(self, *items, **extra):
        payload = {
            "event": self.event.pk,
            "items": [{"ticket_type": t.pk, "quantity": q} for t, q in items],
            **extra,
        }
        return self.client.post("/api/bookings/", payload, format="json")

    def pay(self, booking_id, outcome="success"):
        payment = self.client.post(f"/api/bookings/{booking_id}/payments/")
        result = self.client.post(f"/api/payments/{payment.json()['id']}/simulate/", {"outcome": outcome})
        return payment, result

    def test_total_is_computed_from_stored_prices_not_client_input(self):
        response = self.book((self.regular, 2), (self.vip, 1), total_amount="1.00", unit_price="0.01")

        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertEqual(body["total_amount"], "799.99")  # 2 x 150.00 + 1 x 499.99
        self.assertEqual(body["status"], BookingStatus.PENDING)
        self.assertEqual([item["unit_price"] for item in body["items"]], ["150.00", "499.99"])

    def test_booking_reserves_inventory_until_paid(self):
        self.book((self.regular, 3))

        self.regular.refresh_from_db()
        self.assertEqual(self.regular.quantity_reserved, 3)
        self.assertEqual(self.regular.quantity_sold, 0)
        self.assertEqual(self.regular.quantity_available, 7)

    def test_cannot_exceed_max_per_purchase(self):
        self.assertError(self.book((self.regular, 5)), 400, "max_per_purchase_exceeded")

    def test_cannot_buy_more_than_available(self):
        self.book((self.vip, 4))

        response = self.book((self.vip, 2))

        self.assertError(response, 409, "insufficient_inventory")
        self.assertEqual(response.json()["error"]["details"]["available"], 1)

    def test_cannot_buy_outside_the_sale_window(self):
        early = make_ticket_type(self.event, name="Later", sale_start=timedelta(days=2))

        self.assertError(self.book((early, 1)), 409, "ticket_type_not_on_sale")

    def test_cannot_buy_ticket_type_of_another_event(self):
        other = make_ticket_type(make_event(self.organizer))

        self.assertError(self.book((other, 1)), 400, "invalid_ticket_type")

    def test_cancelled_and_draft_events_do_not_sell(self):
        for status in (EventStatus.CANCELLED, EventStatus.DRAFT):
            self.event.status = status
            self.event.save()
            self.assertError(self.book((self.regular, 1)), 409, "event_not_on_sale")

    def test_successful_payment_confirms_booking_issues_tickets_and_records_sale(self):
        booking_id = self.book((self.regular, 2)).json()["id"]

        payment, result = self.pay(booking_id)

        self.assertEqual(payment.status_code, 201)
        self.assertEqual(payment.json()["amount"], "300.00")
        self.assertEqual(result.json()["status"], PaymentStatus.SUCCEEDED)
        booking = Booking.objects.get(pk=booking_id)
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.channel, SalesChannel.ONLINE)
        self.assertEqual(booking.tickets.count(), 2)
        self.assertEqual(booking.payments.get().method, PaymentMethod.ONLINE)
        self.regular.refresh_from_db()
        self.assertEqual((self.regular.quantity_sold, self.regular.quantity_reserved), (2, 0))
        sale = FinancialTransaction.objects.get(booking=booking, type=TransactionType.TICKET_SALE)
        self.assertEqual(sale.amount, Decimal("300.00"))

    def test_failed_payment_keeps_booking_pending_without_tickets_and_allows_retry(self):
        booking_id = self.book((self.regular, 1)).json()["id"]

        _, failed = self.pay(booking_id, outcome="failure")
        _, retried = self.pay(booking_id, outcome="success")

        self.assertEqual(failed.json()["status"], PaymentStatus.FAILED)
        self.assertEqual(retried.json()["status"], PaymentStatus.SUCCEEDED)
        booking = Booking.objects.get(pk=booking_id)
        self.assertEqual(booking.payments.count(), 2)
        self.assertEqual(booking.tickets.count(), 1)

    def test_initiating_payment_twice_returns_the_same_open_payment(self):
        booking_id = self.book((self.regular, 1)).json()["id"]

        first = self.client.post(f"/api/bookings/{booking_id}/payments/")
        second = self.client.post(f"/api/bookings/{booking_id}/payments/")

        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(first.json()["id"], second.json()["id"])

    def test_duplicate_payment_processing_is_rejected(self):
        booking_id = self.book((self.regular, 2)).json()["id"]
        payment, _ = self.pay(booking_id)
        payment_id = payment.json()["id"]

        again = self.client.post(f"/api/payments/{payment_id}/simulate/", {"outcome": "success"})
        new_payment = self.client.post(f"/api/bookings/{booking_id}/payments/")

        self.assertError(again, 409, "payment_already_processed")
        self.assertError(new_payment, 409, "booking_already_paid")
        self.assertEqual(Ticket.objects.filter(booking_id=booking_id).count(), 2)
        self.assertEqual(FinancialTransaction.objects.filter(booking_id=booking_id).count(), 2)  # sale + fee

    def test_expired_hold_cannot_be_paid_and_its_tickets_are_released(self):
        booking_id = self.book((self.vip, 4)).json()["id"]
        payment_id = self.client.post(f"/api/bookings/{booking_id}/payments/").json()["id"]
        Booking.objects.filter(pk=booking_id).update(expires_at=timezone.now() - timedelta(seconds=1))

        result = self.client.post(f"/api/payments/{payment_id}/simulate/", {"outcome": "success"})

        self.assertEqual(result.json()["status"], PaymentStatus.FAILED)
        self.assertEqual(Booking.objects.get(pk=booking_id).status, BookingStatus.EXPIRED)
        self.vip.refresh_from_db()
        self.assertEqual(self.vip.quantity_reserved, 0)
        self.assertFalse(Ticket.objects.filter(booking_id=booking_id).exists())

    def test_expired_holds_are_released_lazily_for_new_buyers(self):
        booking_id = self.book((self.vip, 4)).json()["id"]
        Booking.objects.filter(pk=booking_id).update(expires_at=timezone.now() - timedelta(seconds=1))

        other = self.client_for(make_user()).post(
            "/api/bookings/",
            {"event": self.event.pk, "items": [{"ticket_type": self.vip.pk, "quantity": 4}]},
            format="json",
        )

        self.assertEqual(other.status_code, 201, other.content)
        self.assertEqual(Booking.objects.get(pk=booking_id).status, BookingStatus.EXPIRED)
        self.vip.refresh_from_db()
        self.assertEqual(self.vip.quantity_reserved, 4)

    def test_cancelling_a_pending_booking_releases_inventory(self):
        booking_id = self.book((self.regular, 3)).json()["id"]

        response = self.client.post(f"/api/bookings/{booking_id}/cancel/")

        self.assertEqual(response.json()["status"], BookingStatus.CANCELLED)
        self.regular.refresh_from_db()
        self.assertEqual(self.regular.quantity_reserved, 0)

    def test_cancelling_the_event_closes_unpaid_bookings_and_their_payments(self):
        booking_id = self.book((self.regular, 1)).json()["id"]
        payment_id = self.client.post(f"/api/bookings/{booking_id}/payments/").json()["id"]
        self.client_for(self.organizer.user).post(f"/api/events/{self.event.pk}/cancel/")

        result = self.client.post(f"/api/payments/{payment_id}/simulate/", {"outcome": "success"})

        self.assertError(result, 409, "payment_already_processed")
        self.assertEqual(Booking.objects.get(pk=booking_id).status, BookingStatus.CANCELLED)
        self.assertEqual(Payment.objects.get(pk=payment_id).status, PaymentStatus.FAILED)
        self.regular.refresh_from_db()
        self.assertEqual(self.regular.quantity_reserved, 0)
