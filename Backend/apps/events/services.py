"""Write-side use cases for events and ticket types."""

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import OrganizerProfile
from apps.core.exceptions import ConflictError, DomainError

from .models import Event, EventStatus, TicketType


def _ensure_editable(event: Event) -> None:
    if event.is_cancelled:
        raise ConflictError("Cancelled events can no longer be modified.", code="event_cancelled")


def create_event(*, organizer: OrganizerProfile, **data) -> Event:
    return Event.objects.create(organizer=organizer, status=EventStatus.DRAFT, **data)


def update_event(event: Event, **data) -> Event:
    _ensure_editable(event)
    new_end = data.get("end_at")
    if new_end is not None:
        latest_sale_end = (
            event.ticket_types.order_by("-sale_end_at").values_list("sale_end_at", flat=True).first()
        )
        if latest_sale_end is not None and new_end < latest_sale_end:
            raise DomainError(
                "The event cannot end before ticket sales close. Adjust the ticket types' sale end first.",
                code="event_ends_before_ticket_sales",
                details={"latest_sale_end_at": latest_sale_end.isoformat()},
            )
    for field, value in data.items():
        setattr(event, field, value)
    event.save()
    return event


@transaction.atomic
def publish_event(event: Event) -> Event:
    event = Event.objects.select_for_update().get(pk=event.pk)
    if event.status != EventStatus.DRAFT:
        raise ConflictError("Only draft events can be published.", code="event_not_draft")
    if event.start_at <= timezone.now():
        raise DomainError("Events that already started cannot be published.", code="event_in_past")
    if not event.ticket_types.exists():
        raise DomainError("Add at least one ticket type before publishing.", code="event_has_no_ticket_types")
    event.status = EventStatus.PUBLISHED
    event.published_at = timezone.now()
    event.save(update_fields=["status", "published_at", "updated_at"])
    return event


@transaction.atomic
def cancel_event(event: Event) -> Event:
    """Cancel an event. Sales stop immediately and its tickets fail validation."""
    event = Event.objects.select_for_update().get(pk=event.pk)
    _ensure_editable(event)
    event.status = EventStatus.CANCELLED
    event.cancelled_at = timezone.now()
    event.save(update_fields=["status", "cancelled_at", "updated_at"])
    return event


def create_ticket_type(*, event: Event, **data) -> TicketType:
    _ensure_editable(event)
    return TicketType.objects.create(event=event, **data)


@transaction.atomic
def update_ticket_type(ticket_type: TicketType, **data) -> TicketType:
    ticket_type = TicketType.objects.select_for_update().select_related("event").get(pk=ticket_type.pk)
    _ensure_editable(ticket_type.event)
    committed = ticket_type.quantity_sold + ticket_type.quantity_reserved
    if data.get("quantity_total", ticket_type.quantity_total) < committed:
        raise DomainError(
            f"Total quantity cannot be lower than the {committed} tickets already sold or reserved.",
            code="quantity_below_committed",
            details={"committed": committed},
        )
    for field, value in data.items():
        setattr(ticket_type, field, value)
    ticket_type.save()
    return ticket_type


@transaction.atomic
def delete_ticket_type(ticket_type: TicketType) -> None:
    ticket_type = TicketType.objects.select_for_update().get(pk=ticket_type.pk)
    if ticket_type.quantity_sold or ticket_type.quantity_reserved or ticket_type.booking_items.exists():
        raise ConflictError("Ticket types that have bookings cannot be deleted.", code="ticket_type_in_use")
    ticket_type.delete()
