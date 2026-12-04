"""Booking, payment and point-of-sale use cases.

Concurrency model
-----------------
Every operation that changes inventory runs in a single database transaction
and takes row locks in one fixed order, which rules out both overselling and
deadlocks::

    event -> its ticket types -> booking -> payment

Locking the event row serializes sales of the *same* event (transactions are
short) and also prevents a sale from interleaving with the event being
cancelled. The ``ticket_type_inventory_within_total`` check constraint is a
final database-level guard against overselling.

Prices and totals are always computed here from stored ticket prices; the
client only ever sends ticket type ids and quantities.
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.core.exceptions import ConflictError, DomainError, ForbiddenError, NotFoundError
from apps.core.money import to_money
from apps.events import services as event_services
from apps.events.models import Event, EventStatus, TicketType
from apps.finance.services import record_refund, record_ticket_sale
from apps.staff.models import PointOfSaleAccount
from apps.tickets.services import cancel_tickets, issue_tickets

from . import notifications
from .models import Booking, BookingItem, BookingStatus, Payment, PaymentMethod, PaymentStatus, SalesChannel


@dataclass(frozen=True)
class OrderLine:
    ticket_type_id: int
    quantity: int


@dataclass(frozen=True)
class WalkInCustomer:
    name: str = ""
    email: str = ""
    phone: str = ""


Inventory = dict[int, TicketType]


# --- Internal helpers ---------------------------------------------------------


def _lock_event_inventory(event_id: int) -> tuple[Event, Inventory]:
    try:
        event = Event.objects.select_for_update().get(pk=event_id)
    except Event.DoesNotExist as exc:
        raise NotFoundError("Event not found.", code="event_not_found") from exc
    ticket_types = TicketType.objects.select_for_update().filter(event=event).order_by("pk")
    return event, {tt.pk: tt for tt in ticket_types}


def _save_inventory(inventory: Inventory) -> None:
    for ticket_type in inventory.values():
        ticket_type.save(update_fields=["quantity_sold", "quantity_reserved", "updated_at"])


def _release_hold(booking: Booking, inventory: Inventory) -> None:
    for item in booking.items.all():
        inventory[item.ticket_type_id].quantity_reserved -= item.quantity


def _fail_open_payments(booking: Booking, *, reason: str, at: datetime) -> None:
    booking.payments.filter(status=PaymentStatus.PENDING).update(
        status=PaymentStatus.FAILED, failure_reason=reason, processed_at=at, updated_at=at
    )


def _close_pending_booking(
    booking: Booking, inventory: Inventory, *, status: str, reason: str, at: datetime
) -> None:
    """Move a pending booking to a terminal state and give its tickets back."""
    _release_hold(booking, inventory)
    booking.status = status
    if status == BookingStatus.CANCELLED:
        booking.cancelled_at = at
    booking.save(update_fields=["status", "cancelled_at", "updated_at"])
    _fail_open_payments(booking, reason=reason, at=at)


def _expire_stale_holds(event: Event, inventory: Inventory, now: datetime) -> int:
    """Release inventory held by unpaid bookings whose hold has run out.

    Runs lazily inside every sale of the event (the caller holds the inventory
    locks), so expired holds never block new buyers even without a scheduler.
    """
    stale = (
        Booking.objects.select_for_update()
        .filter(event=event, status=BookingStatus.PENDING, expires_at__lte=now)
        .prefetch_related("items")
    )
    count = 0
    for booking in stale:
        _close_pending_booking(
            booking, inventory, status=BookingStatus.EXPIRED, reason="Booking hold expired.", at=now
        )
        count += 1
    return count


def _build_items(
    event: Event, inventory: Inventory, lines: Sequence[OrderLine], now: datetime
) -> tuple[list[BookingItem], Decimal]:
    """Validate an order against current inventory and price it from stored prices."""
    if event.status != EventStatus.PUBLISHED:
        raise ConflictError("Tickets for this event are not on sale.", code="event_not_on_sale")
    if event.end_at <= now:
        raise ConflictError("This event has already ended.", code="event_ended")
    if not lines:
        raise DomainError("Select at least one ticket.", code="empty_order")
    if len({line.ticket_type_id for line in lines}) != len(lines):
        raise DomainError("Each ticket type may appear only once per order.", code="duplicate_ticket_type")

    items: list[BookingItem] = []
    total = Decimal("0")
    for line in lines:
        ticket_type = inventory.get(line.ticket_type_id)
        if ticket_type is None:
            raise DomainError(
                "Ticket type does not belong to this event.",
                code="invalid_ticket_type",
                details={"ticket_type": line.ticket_type_id},
            )
        if line.quantity < 1:
            raise DomainError("Quantity must be at least 1.", code="invalid_quantity")
        if line.quantity > ticket_type.max_per_purchase:
            raise DomainError(
                f"At most {ticket_type.max_per_purchase} '{ticket_type.name}' tickets can be bought at once.",
                code="max_per_purchase_exceeded",
                details={"ticket_type": ticket_type.pk, "max_per_purchase": ticket_type.max_per_purchase},
            )
        if not ticket_type.is_on_sale(now):
            raise ConflictError(
                f"'{ticket_type.name}' tickets are not on sale right now.",
                code="ticket_type_not_on_sale",
                details={"ticket_type": ticket_type.pk},
            )
        if line.quantity > ticket_type.quantity_available:
            raise ConflictError(
                f"Only {ticket_type.quantity_available} '{ticket_type.name}' tickets are left.",
                code="insufficient_inventory",
                details={"ticket_type": ticket_type.pk, "available": ticket_type.quantity_available},
            )
        items.append(
            BookingItem(ticket_type=ticket_type, quantity=line.quantity, unit_price=ticket_type.price)
        )
        total += ticket_type.price * line.quantity
    return items, to_money(total)


def _finalize_paid_booking(booking: Booking, payment: Payment) -> None:
    """Side effects of a successful payment: e-tickets, ledger entries, confirmation email."""
    issue_tickets(booking)
    record_ticket_sale(booking=booking, payment=payment)
    notifications.booking_confirmed(booking)


def _refund_locked(
    booking: Booking, inventory: Inventory, *, reason: str, at: datetime, allow_used: bool
) -> None:
    """Refund a confirmed booking whose event inventory is already locked by the caller."""
    if booking.status != BookingStatus.CONFIRMED:
        raise ConflictError("Only confirmed bookings can be refunded.", code="booking_not_refundable")
    cancel_tickets(booking, allow_used=allow_used)
    payment = booking.payments.select_for_update().get(status=PaymentStatus.SUCCEEDED)
    payment.status = PaymentStatus.REFUNDED
    payment.refunded_at = at
    payment.refund_reason = reason
    payment.save(update_fields=["status", "refunded_at", "refund_reason", "updated_at"])
    booking.status = BookingStatus.REFUNDED
    booking.refunded_at = at
    booking.save(update_fields=["status", "refunded_at", "updated_at"])
    for item in booking.items.all():
        inventory[item.ticket_type_id].quantity_sold -= item.quantity  # back on sale
    record_refund(booking=booking, payment=payment)
    notifications.booking_refunded(booking, reason=reason)


# --- Online sales ----------------------------------------------------------------


def create_online_booking(*, customer: User, event_id: int, lines: Sequence[OrderLine]) -> Booking:
    """Reserve tickets for an attendee. The booking must be paid before ``expires_at``."""
    now = timezone.now()
    with transaction.atomic():
        event, inventory = _lock_event_inventory(event_id)
        _expire_stale_holds(event, inventory, now)
        items, total = _build_items(event, inventory, lines, now)

        booking = Booking.objects.create(
            event=event,
            channel=SalesChannel.ONLINE,
            status=BookingStatus.PENDING,
            customer=customer,
            customer_name=customer.full_name,
            customer_email=customer.email,
            customer_phone=customer.phone_number,
            total_amount=total,
            expires_at=now + timedelta(minutes=settings.BOOKING_HOLD_MINUTES),
        )
        for item in items:
            item.booking = booking
            inventory[item.ticket_type_id].quantity_reserved += item.quantity
        BookingItem.objects.bulk_create(items)
        _save_inventory(inventory)
    return booking


def initiate_online_payment(*, booking_id: int, customer: User) -> tuple[Payment, bool]:
    """Open a simulated payment for a pending booking.

    Idempotent: if an open attempt already exists it is returned instead of a
    second one (``created`` is ``False``). The amount always comes from the
    booking total computed server-side.
    """
    with transaction.atomic():
        try:
            booking = Booking.objects.select_for_update().get(pk=booking_id, customer=customer)
        except Booking.DoesNotExist as exc:
            raise NotFoundError("Booking not found.", code="booking_not_found") from exc
        if booking.status == BookingStatus.CONFIRMED:
            raise ConflictError("This booking has already been paid.", code="booking_already_paid")
        if booking.status != BookingStatus.PENDING:
            raise ConflictError(
                f"This booking is {booking.get_status_display().lower()} and cannot be paid.",
                code="booking_not_payable",
            )
        if booking.is_hold_expired:
            raise ConflictError("The reservation has expired. Please book again.", code="booking_expired")

        open_payment = booking.payments.filter(status=PaymentStatus.PENDING).first()
        if open_payment is not None:
            return open_payment, False
        payment = Payment.objects.create(
            booking=booking,
            method=PaymentMethod.ONLINE,
            status=PaymentStatus.PENDING,
            amount=booking.total_amount,
            recorded_by=customer,
        )
    return payment, True


def simulate_payment_result(*, payment_id: int, customer: User, succeed: bool) -> Payment:
    """Act as the payment gateway callback for a simulated online payment.

    A payment is processed exactly once: any further attempt raises
    ``payment_already_processed``. A failed payment leaves the booking pending
    so the attendee can retry until the hold expires.
    """
    try:
        payment = Payment.objects.select_related("booking").get(pk=payment_id, booking__customer=customer)
    except Payment.DoesNotExist as exc:
        raise NotFoundError("Payment not found.", code="payment_not_found") from exc

    now = timezone.now()
    with transaction.atomic():
        event, inventory = _lock_event_inventory(payment.booking.event_id)
        booking = Booking.objects.select_for_update().prefetch_related("items").get(pk=payment.booking_id)
        payment = Payment.objects.select_for_update().get(pk=payment.pk)

        if payment.status != PaymentStatus.PENDING:
            raise ConflictError(
                "This payment has already been processed.",
                code="payment_already_processed",
                details={"status": payment.status},
            )

        failure_reason = ""
        if not succeed:
            failure_reason = "Payment was declined by the simulated gateway."
        elif booking.status != BookingStatus.PENDING:
            failure_reason = "The booking is no longer awaiting payment."
        elif booking.is_hold_expired:
            failure_reason = "The reservation expired before the payment completed."
            _close_pending_booking(
                booking, inventory, status=BookingStatus.EXPIRED, reason=failure_reason, at=now
            )
        elif event.status != EventStatus.PUBLISHED:
            failure_reason = "The event is no longer on sale."
            _close_pending_booking(
                booking, inventory, status=BookingStatus.CANCELLED, reason=failure_reason, at=now
            )

        if failure_reason:
            payment.status = PaymentStatus.FAILED
            payment.failure_reason = failure_reason
            payment.processed_at = now
            payment.save(update_fields=["status", "failure_reason", "processed_at", "updated_at"])
            _save_inventory(inventory)
            return payment

        for item in booking.items.all():
            ticket_type = inventory[item.ticket_type_id]
            ticket_type.quantity_reserved -= item.quantity
            ticket_type.quantity_sold += item.quantity
        _save_inventory(inventory)

        payment.status = PaymentStatus.SUCCEEDED
        payment.processed_at = now
        payment.save(update_fields=["status", "processed_at", "updated_at"])
        booking.status = BookingStatus.CONFIRMED
        booking.confirmed_at = now
        booking.save(update_fields=["status", "confirmed_at", "updated_at"])

        _finalize_paid_booking(booking, payment)
    return payment


def cancel_pending_booking(*, booking_id: int, customer: User) -> Booking:
    """Let an attendee abandon an unpaid booking and release its tickets immediately."""
    try:
        booking = Booking.objects.get(pk=booking_id, customer=customer)
    except Booking.DoesNotExist as exc:
        raise NotFoundError("Booking not found.", code="booking_not_found") from exc

    now = timezone.now()
    with transaction.atomic():
        _, inventory = _lock_event_inventory(booking.event_id)
        booking = Booking.objects.select_for_update().prefetch_related("items").get(pk=booking.pk)
        if booking.status != BookingStatus.PENDING:
            raise ConflictError(
                "Only bookings awaiting payment can be cancelled.", code="booking_not_cancellable"
            )
        _close_pending_booking(
            booking,
            inventory,
            status=BookingStatus.CANCELLED,
            reason="Booking cancelled by customer.",
            at=now,
        )
        _save_inventory(inventory)
    return booking


def refund_booking(*, booking_id: int, reason: str = "") -> Booking:
    """Simulated refund of a paid booking (online or cash).

    Tickets are cancelled, the stock goes back on sale, the payment is marked
    refunded and the ledger gets an exact reversal of the sale and its fee.
    Bookings whose tickets were already used cannot be refunded. The caller
    is responsible for checking that the user may refund this booking.
    """
    event_id = Booking.objects.filter(pk=booking_id).values_list("event_id", flat=True).first()
    if event_id is None:
        raise NotFoundError("Booking not found.", code="booking_not_found")
    now = timezone.now()
    with transaction.atomic():
        _, inventory = _lock_event_inventory(event_id)
        booking = Booking.objects.select_for_update().prefetch_related("items").get(pk=booking_id)
        _refund_locked(booking, inventory, reason=reason, at=now, allow_used=False)
        _save_inventory(inventory)
    return booking


def cancel_event_and_refund(*, event_id: int, reason: str = "") -> tuple[Event, int]:
    """Cancel an event and settle every booking in one transaction.

    Unpaid bookings are cancelled and every paid booking (online or POS) is
    refunded, so attendees are never left paying for an event that will not
    happen. Returns the event and the number of refunded bookings.
    """
    reason = reason or "The event was cancelled."
    now = timezone.now()
    with transaction.atomic():
        event, inventory = _lock_event_inventory(event_id)
        event = event_services.cancel_event(event)
        bookings = (
            Booking.objects.select_for_update()
            .filter(event=event, status__in=[BookingStatus.PENDING, BookingStatus.CONFIRMED])
            .prefetch_related("items")
            .order_by("pk")
        )
        refunded = 0
        for booking in bookings:
            if booking.status == BookingStatus.PENDING:
                _close_pending_booking(
                    booking, inventory, status=BookingStatus.CANCELLED, reason=reason, at=now
                )
            else:
                _refund_locked(booking, inventory, reason=reason, at=now, allow_used=True)
                refunded += 1
        _save_inventory(inventory)
    return event, refunded


def expire_stale_bookings(event_ids: Iterable[int] | None = None) -> int:
    """Expire every overdue hold (used by the ``expire_bookings`` command)."""
    now = timezone.now()
    if event_ids is None:
        event_ids = (
            Booking.objects.filter(status=BookingStatus.PENDING, expires_at__lte=now)
            .values_list("event_id", flat=True)
            .distinct()
        )
    expired = 0
    for event_id in list(event_ids):
        with transaction.atomic():
            event, inventory = _lock_event_inventory(event_id)
            expired += _expire_stale_holds(event, inventory, now)
            _save_inventory(inventory)
    return expired


# --- Point-of-sale ----------------------------------------------------------------


def create_pos_sale(
    *,
    pos_account: PointOfSaleAccount,
    event_id: int,
    lines: Sequence[OrderLine],
    customer: WalkInCustomer,
) -> Booking:
    """Sell tickets for cash at a sales desk. Confirmed and ticketed immediately."""
    if not pos_account.events.filter(pk=event_id).exists():
        raise ForbiddenError("This point of sale is not assigned to the event.", code="event_not_assigned")

    now = timezone.now()
    with transaction.atomic():
        event, inventory = _lock_event_inventory(event_id)
        _expire_stale_holds(event, inventory, now)
        items, total = _build_items(event, inventory, lines, now)

        booking = Booking.objects.create(
            event=event,
            channel=SalesChannel.POINT_OF_SALE,
            status=BookingStatus.CONFIRMED,
            point_of_sale=pos_account,
            customer_name=customer.name,
            customer_email=customer.email,
            customer_phone=customer.phone,
            total_amount=total,
            confirmed_at=now,
        )
        for item in items:
            item.booking = booking
            inventory[item.ticket_type_id].quantity_sold += item.quantity
        BookingItem.objects.bulk_create(items)
        _save_inventory(inventory)

        payment = Payment.objects.create(
            booking=booking,
            method=PaymentMethod.CASH,
            status=PaymentStatus.SUCCEEDED,
            amount=total,
            recorded_by=pos_account.user,
            processed_at=now,
        )
        _finalize_paid_booking(booking, payment)
    return booking
