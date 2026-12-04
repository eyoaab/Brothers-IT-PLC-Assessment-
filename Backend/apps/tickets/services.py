from django.db import IntegrityError, transaction

from apps.bookings.models import Booking, BookingStatus
from apps.core.exceptions import ConflictError, DomainError, ForbiddenError, NotFoundError
from apps.events.models import EventStatus
from apps.staff.models import ScannerAccount

from .models import Ticket, TicketCheckIn, TicketStatus


def issue_tickets(booking: Booking) -> list[Ticket]:
    """Create one e-ticket per purchased admission of a confirmed booking.

    Must run inside the transaction that confirms the booking.
    """
    if booking.status != BookingStatus.CONFIRMED:
        raise DomainError("Tickets can only be issued for confirmed bookings.", code="booking_not_confirmed")
    if booking.tickets.exists():
        raise ConflictError("Tickets were already issued for this booking.", code="tickets_already_issued")
    tickets = [
        Ticket(booking=booking, booking_item=item)
        for item in booking.items.all()
        for _ in range(item.quantity)
    ]
    return Ticket.objects.bulk_create(tickets)


def cancel_tickets(booking: Booking, *, allow_used: bool = False) -> int:
    """Invalidate every ticket of a booking (refunds). Must run inside the refund transaction.

    Unless ``allow_used`` is set, a booking whose tickets were already used at
    the entrance cannot be cancelled.
    """
    tickets = Ticket.objects.select_for_update().filter(booking=booking)
    if not allow_used and tickets.filter(status=TicketStatus.USED).exists():
        raise ConflictError(
            "Tickets of this booking have already been used at the entrance.", code="tickets_already_used"
        )
    return tickets.exclude(status=TicketStatus.CANCELLED).update(status=TicketStatus.CANCELLED)


def find_ticket_id(code: str) -> int:
    """Resolve a scanned QR token or a manually typed ticket number."""
    code = code.strip()
    ticket_id = (
        Ticket.objects.filter(qr_token=code).values_list("pk", flat=True).first()
        or Ticket.objects.filter(ticket_number=code.upper()).values_list("pk", flat=True).first()
    )
    if ticket_id is None:
        raise NotFoundError("No ticket matches this code.", code="ticket_not_found")
    return ticket_id


def check_in_ticket(*, scanner: ScannerAccount, code: str) -> TicketCheckIn:
    """Validate a ticket at the entrance and record attendance exactly once.

    The ticket row is locked for the duration of the check, so two scanners
    validating the same ticket at the same moment are serialized: the first
    succeeds, the second sees it as already used. The unique one-to-one
    check-in row is a database-level backstop.
    """
    ticket_id = find_ticket_id(code)
    try:
        with transaction.atomic():
            ticket = (
                Ticket.objects.select_for_update(of=("self",))
                .select_related("booking__event", "booking_item__ticket_type")
                .get(pk=ticket_id)
            )
            event = ticket.booking.event
            if not scanner.events.filter(pk=event.pk).exists():
                raise ForbiddenError(
                    "This ticket is for an event you are not assigned to.", code="event_not_assigned"
                )
            if ticket.status == TicketStatus.CANCELLED:
                raise ConflictError("This ticket has been cancelled.", code="ticket_cancelled")
            if ticket.booking.status != BookingStatus.CONFIRMED:
                raise ConflictError("This ticket's booking is not confirmed.", code="booking_not_confirmed")
            if event.status == EventStatus.CANCELLED:
                raise ConflictError("This event has been cancelled.", code="event_cancelled")
            if ticket.status == TicketStatus.USED:
                previous = TicketCheckIn.objects.select_related("scanner").get(ticket=ticket)
                raise ConflictError(
                    "This ticket has already been used.",
                    code="ticket_already_used",
                    details={
                        "ticket_number": ticket.ticket_number,
                        "checked_in_at": previous.checked_in_at.isoformat(),
                        "scanner": previous.scanner.display_name,
                    },
                )

            ticket.status = TicketStatus.USED
            ticket.save(update_fields=["status", "updated_at"])
            return TicketCheckIn.objects.create(ticket=ticket, scanner=scanner)
    except IntegrityError as exc:  # pragma: no cover - only reachable if the row lock is bypassed
        raise ConflictError("This ticket has already been used.", code="ticket_already_used") from exc
