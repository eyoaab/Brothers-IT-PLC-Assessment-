"""Concurrency tests. They run real threads against PostgreSQL (never SQLite)."""

from django.test import TransactionTestCase

from apps.bookings import services
from apps.bookings.models import Booking, BookingStatus, PaymentStatus
from apps.core.exceptions import ConflictError
from apps.core.testing import (
    line,
    make_event,
    make_organizer,
    make_pos_account,
    make_ticket_type,
    make_user,
    run_concurrently,
)
from apps.tickets.models import Ticket


class InventoryConcurrencyTests(TransactionTestCase):
    def setUp(self):
        organizer = make_organizer()
        self.ticket_type = make_ticket_type(make_event(organizer), quantity=5)
        self.buyers = [make_user() for _ in range(12)]
        self.desk = make_pos_account(organizer, events=[self.ticket_type.event])

    def test_simultaneous_buyers_never_oversell(self):
        def attempt(i):
            if i % 3 == 0:  # mix counter sales with online bookings
                return services.create_pos_sale(
                    pos_account=self.desk,
                    event_id=self.ticket_type.event_id,
                    lines=[line(self.ticket_type)],
                    customer=services.WalkInCustomer(),
                )
            return services.create_online_booking(
                customer=self.buyers[i], event_id=self.ticket_type.event_id, lines=[line(self.ticket_type)]
            )

        results = run_concurrently(attempt, workers=12)

        successes = [r for r in results if isinstance(r, Booking)]
        failures = [r for r in results if isinstance(r, Exception)]
        self.assertEqual(len(successes), 5)
        self.assertTrue(all(isinstance(f, ConflictError) for f in failures), failures)
        self.ticket_type.refresh_from_db()
        self.assertEqual(self.ticket_type.quantity_sold + self.ticket_type.quantity_reserved, 5)

    def test_payment_processed_concurrently_confirms_exactly_once(self):
        buyer = self.buyers[0]
        booking = services.create_online_booking(
            customer=buyer, event_id=self.ticket_type.event_id, lines=[line(self.ticket_type, 2)]
        )
        payment, _ = services.initiate_online_payment(booking_id=booking.pk, customer=buyer)

        results = run_concurrently(
            lambda _: services.simulate_payment_result(payment_id=payment.pk, customer=buyer, succeed=True),
            workers=4,
        )

        self.assertEqual(sum(1 for r in results if not isinstance(r, Exception)), 1)
        self.assertTrue(all(isinstance(r, ConflictError) for r in results if isinstance(r, Exception)))
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.payments.filter(status=PaymentStatus.SUCCEEDED).count(), 1)
        self.assertEqual(Ticket.objects.filter(booking=booking).count(), 2)
        self.ticket_type.refresh_from_db()
        self.assertEqual((self.ticket_type.quantity_sold, self.ticket_type.quantity_reserved), (2, 0))
