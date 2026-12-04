from decimal import Decimal

from django.core import mail
from django.test import TransactionTestCase

from apps.accounts.models import Role
from apps.bookings import services
from apps.bookings.models import Booking, BookingStatus, PaymentStatus
from apps.core.exceptions import ConflictError
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    line,
    make_event,
    make_organizer,
    make_payout_account,
    make_pos_account,
    make_scanner_account,
    make_ticket_type,
    make_user,
    run_concurrently,
    sell_at_pos,
)
from apps.events.models import EventStatus
from apps.finance import services as finance_services
from apps.finance.models import FinancialTransaction, PlatformSettings, TransactionType
from apps.finance.selectors import get_organizer_balance
from apps.tickets.models import TicketStatus
from apps.tickets.services import check_in_ticket


def set_fee(percent: str) -> None:
    platform = PlatformSettings.load()
    platform.platform_fee_percent = Decimal(percent)
    platform.platform_fee_fixed = Decimal("0")
    platform.minimum_payout_amount = Decimal("1.00")
    platform.save()


class RefundTests(ApiTestCase):
    def setUp(self):
        set_fee("10.00")
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event, price="100.00", quantity=10)
        self.attendee = make_user()
        self.booking = buy_online(self.attendee, self.ticket_type, 2)
        self.client = self.client_for(self.organizer.user)

    def refund(self, booking=None, client=None):
        booking = booking or self.booking
        return (client or self.client).post(
            f"/api/bookings/{booking.pk}/refund/", {"reason": "Customer request"}
        )

    def test_refund_reverses_everything_exactly(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.refund()

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], BookingStatus.REFUNDED)
        self.booking.refresh_from_db()
        payment = self.booking.payments.get()
        self.assertEqual(
            (payment.status, payment.refund_reason), (PaymentStatus.REFUNDED, "Customer request")
        )
        self.assertTrue(all(t.status == TicketStatus.CANCELLED for t in self.booking.tickets.all()))
        self.ticket_type.refresh_from_db()
        self.assertEqual(self.ticket_type.quantity_sold, 0)  # back on sale
        amounts = dict(self.booking.transactions.values_list("type", "amount"))
        self.assertEqual(amounts[TransactionType.REFUND], Decimal("-200.00"))
        self.assertEqual(amounts[TransactionType.FEE_REFUND], Decimal("20.00"))
        balance = get_organizer_balance(self.organizer)
        self.assertEqual((balance.gross_revenue, balance.platform_fees, balance.ledger_balance), (0, 0, 0))
        self.assertEqual(balance.refunds, Decimal("200.00"))
        self.assertEqual(mail.outbox[-1].to, [self.attendee.email])
        self.assertIn("refunded", mail.outbox[-1].body)

    def test_cash_sales_can_be_refunded(self):
        desk = make_pos_account(self.organizer, events=[self.event])
        sale = sell_at_pos(desk, self.ticket_type, 3)

        response = self.refund(sale)

        self.assertEqual(response.json()["status"], BookingStatus.REFUNDED)
        self.assertEqual(sale.payments.get().status, PaymentStatus.REFUNDED)

    def test_refund_happens_only_once(self):
        self.refund()

        self.assertError(self.refund(), 409, "booking_not_refundable")
        self.assertEqual(FinancialTransaction.objects.filter(type=TransactionType.REFUND).count(), 1)

    def test_used_tickets_block_a_refund(self):
        scanner = make_scanner_account(self.organizer, events=[self.event])
        check_in_ticket(scanner=scanner, code=self.booking.tickets.first().qr_token)

        self.assertError(self.refund(), 409, "tickets_already_used")
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.CONFIRMED)

    def test_refunded_tickets_fail_validation(self):
        self.refund()
        scanner = make_scanner_account(self.organizer, events=[self.event])

        response = self.client_for(scanner.user).post(
            "/api/tickets/validate/", {"code": self.booking.tickets.first().qr_token}
        )

        self.assertError(response, 409, "ticket_cancelled")

    def test_unpaid_bookings_cannot_be_refunded(self):
        pending = services.create_online_booking(
            customer=self.attendee, event_id=self.event.pk, lines=[line(self.ticket_type)]
        )

        self.assertError(self.refund(pending), 409, "booking_not_refundable")

    def test_who_may_refund(self):
        attendee = self.refund(client=self.client_for(self.attendee))
        rival = self.refund(client=self.client_for(make_organizer().user))
        admin = self.refund(client=self.client_for(make_user(Role.ADMIN)))

        self.assertEqual((attendee.status_code, rival.status_code, admin.status_code), (403, 404, 200))

    def test_refund_after_payout_leaves_a_debt_that_blocks_new_payouts(self):
        account = make_payout_account(self.organizer)
        payout = finance_services.request_payout(
            organizer=self.organizer, payout_account=account, amount=Decimal("180.00")
        )
        finance_services.approve_payout(payout_id=payout.pk, reviewer=make_user(Role.ADMIN))

        self.refund()

        self.assertEqual(get_organizer_balance(self.organizer).available_balance, Decimal("-180.00"))
        response = self.client.post(
            "/api/organizer/payouts/", {"payout_account": account.pk, "amount": "1.00"}
        )
        self.assertError(response, 400, "insufficient_balance")


class EventCancellationTests(ApiTestCase):
    def setUp(self):
        set_fee("5.00")
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event, price="50.00")
        self.online = buy_online(make_user(), self.ticket_type, 2)
        self.cash = sell_at_pos(make_pos_account(self.organizer, events=[self.event]), self.ticket_type, 1)
        self.pending = services.create_online_booking(
            customer=make_user(), event_id=self.event.pk, lines=[line(self.ticket_type, 4)]
        )
        scanner = make_scanner_account(self.organizer, events=[self.event])
        check_in_ticket(scanner=scanner, code=self.online.tickets.first().qr_token)

    def test_cancelling_an_event_refunds_paid_and_closes_pending_bookings(self):
        response = self.client_for(self.organizer.user).post(
            f"/api/events/{self.event.pk}/cancel/", {"reason": "Venue flooded"}
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], EventStatus.CANCELLED)
        self.assertEqual(response.json()["refunded_bookings"], 2)  # online (even with a used ticket) + cash
        statuses = dict(Booking.objects.values_list("pk", "status"))
        self.assertEqual(statuses[self.online.pk], BookingStatus.REFUNDED)
        self.assertEqual(statuses[self.cash.pk], BookingStatus.REFUNDED)
        self.assertEqual(statuses[self.pending.pk], BookingStatus.CANCELLED)
        self.ticket_type.refresh_from_db()
        self.assertEqual((self.ticket_type.quantity_sold, self.ticket_type.quantity_reserved), (0, 0))
        self.assertEqual(get_organizer_balance(self.organizer).ledger_balance, Decimal("0.00"))

    def test_an_event_can_only_be_cancelled_once(self):
        client = self.client_for(self.organizer.user)
        client.post(f"/api/events/{self.event.pk}/cancel/")

        self.assertError(client.post(f"/api/events/{self.event.pk}/cancel/"), 409, "event_cancelled")
        self.assertEqual(FinancialTransaction.objects.filter(type=TransactionType.REFUND).count(), 2)


class ConcurrentRefundTests(TransactionTestCase):
    def test_simultaneous_refunds_reverse_the_sale_once(self):
        set_fee("10.00")
        organizer = make_organizer()
        booking = buy_online(make_user(), make_ticket_type(make_event(organizer), price="80.00"), 2)

        results = run_concurrently(lambda _: services.refund_booking(booking_id=booking.pk), workers=4)

        self.assertEqual(sum(isinstance(r, Booking) for r in results), 1)
        self.assertTrue(all(isinstance(r, ConflictError) for r in results if isinstance(r, Exception)))
        self.assertEqual(FinancialTransaction.objects.filter(type=TransactionType.REFUND).count(), 1)
        self.assertEqual(get_organizer_balance(organizer).ledger_balance, Decimal("0.00"))
