from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

from apps.bookings import services as booking_services
from apps.bookings.models import Booking, BookingItem, BookingStatus, Payment, PaymentStatus
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    line,
    make_event,
    make_organizer,
    make_payout_account,
    make_pos_account,
    make_ticket_type,
    make_user,
    sell_at_pos,
)
from apps.events.models import TicketType
from apps.finance import services as finance_services
from apps.finance.models import FinancialTransaction, TransactionType
from apps.finance.selectors import get_organizer_balance
from apps.tickets.models import Ticket, TicketStatus


def total(queryset, field="amount"):
    return queryset.aggregate(total=Sum(field))["total"] or Decimal("0")


class FinancialConsistencyTests(ApiTestCase):
    """After a realistic mix of activity, every independent record must agree."""

    def setUp(self):
        self.organizer = make_organizer()
        event = make_event(self.organizer)
        self.regular = make_ticket_type(event, price="120.50", quantity=50)
        self.vip = make_ticket_type(event, price="999.99", quantity=10)
        desk = make_pos_account(self.organizer, events=[event])
        attendee = make_user()

        buy_online(attendee, self.regular, 3)
        buy_online(attendee, self.vip, 1)
        sell_at_pos(desk, self.regular, 2)
        sell_at_pos(desk, self.vip, 2)
        # A refunded sale must be exactly reversed.
        refunded = sell_at_pos(desk, self.vip, 1)
        booking_services.refund_booking(booking_id=refunded.pk, reason="test")
        # A failed payment, an abandoned booking and an expired hold must leave no financial trace.
        failed = booking_services.create_online_booking(
            customer=attendee, event_id=event.pk, lines=[line(self.vip)]
        )
        payment, _ = booking_services.initiate_online_payment(booking_id=failed.pk, customer=attendee)
        booking_services.simulate_payment_result(payment_id=payment.pk, customer=attendee, succeed=False)
        abandoned = booking_services.create_online_booking(
            customer=attendee, event_id=event.pk, lines=[line(self.regular)]
        )
        booking_services.cancel_pending_booking(booking_id=abandoned.pk, customer=attendee)
        expired = booking_services.create_online_booking(
            customer=attendee, event_id=event.pk, lines=[line(self.regular, 4)]
        )
        Booking.objects.filter(pk=expired.pk).update(expires_at=timezone.now() - timedelta(minutes=1))
        booking_services.expire_stale_bookings()
        # One approved and one rejected payout.
        account = make_payout_account(self.organizer)
        admin = make_user("admin")
        approved = finance_services.request_payout(
            organizer=self.organizer, payout_account=account, amount=Decimal("500")
        )
        finance_services.approve_payout(payout_id=approved.pk, reviewer=admin)
        rejected = finance_services.request_payout(
            organizer=self.organizer, payout_account=account, amount=Decimal("200")
        )
        finance_services.reject_payout(payout_id=rejected.pk, reviewer=admin)

    def test_sales_ledger_matches_payments_and_bookings(self):
        confirmed = Booking.objects.filter(status=BookingStatus.CONFIRMED)
        ledger_sales = total(
            FinancialTransaction.objects.filter(
                type__in=[TransactionType.TICKET_SALE, TransactionType.REFUND]
            )
        )

        self.assertEqual(ledger_sales, total(Payment.objects.filter(status=PaymentStatus.SUCCEEDED)))
        self.assertEqual(ledger_sales, total(confirmed, "total_amount"))
        self.assertEqual(ledger_sales, Decimal("3602.47"))  # 3x120.50 + 999.99 + 2x120.50 + 2x999.99

    def test_inventory_matches_issued_tickets(self):
        sold_items = total(BookingItem.objects.filter(booking__status=BookingStatus.CONFIRMED), "quantity")

        live_tickets = Ticket.objects.exclude(status=TicketStatus.CANCELLED).count()
        self.assertEqual(sold_items, live_tickets)
        self.assertEqual(total(TicketType.objects.all(), "quantity_sold"), live_tickets)
        self.assertEqual(Ticket.objects.filter(status=TicketStatus.CANCELLED).count(), 1)  # the refunded one
        # Only the booking whose payment failed still holds stock (it may be retried until it expires).
        held = total(BookingItem.objects.filter(booking__status=BookingStatus.PENDING), "quantity")
        self.assertEqual(held, 1)
        self.assertEqual(total(TicketType.objects.all(), "quantity_reserved"), held)

    def test_balance_equals_sum_of_ledger(self):
        balance = get_organizer_balance(self.organizer)

        self.assertEqual(
            balance.ledger_balance, total(FinancialTransaction.objects.filter(organizer=self.organizer))
        )
        self.assertEqual(balance.paid_out, Decimal("500.00"))
        self.assertEqual(balance.net_income - balance.paid_out, balance.ledger_balance)
        self.assertEqual(balance.available_balance, balance.ledger_balance)  # nothing pending

    def test_every_sale_has_exactly_one_sale_and_one_fee_entry(self):
        for booking in Booking.objects.filter(status=BookingStatus.CONFIRMED):
            types = sorted(booking.transactions.values_list("type", flat=True))
            self.assertEqual(types, [TransactionType.PLATFORM_FEE, TransactionType.TICKET_SALE])
        self.assertFalse(
            FinancialTransaction.objects.exclude(
                booking__status__in=[BookingStatus.CONFIRMED, BookingStatus.REFUNDED]
            )
            .exclude(type=TransactionType.PAYOUT)
            .exists()
        )

    def test_refunds_net_to_zero(self):
        for booking in Booking.objects.filter(status=BookingStatus.REFUNDED):
            self.assertEqual(total(booking.transactions.all()), Decimal("0.00"))
            self.assertEqual(booking.transactions.count(), 4)  # sale, fee, refund, fee refund
