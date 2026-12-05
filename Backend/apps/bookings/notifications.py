
from apps.core.notifications import send_notification
from apps.core.timezones import event_local

from .models import Booking


def _recipient(booking: Booking) -> str:
    return booking.customer.email if booking.customer_id else booking.customer_email


def _event_lines(booking: Booking) -> str:
    event = booking.event
    start = event_local(event.start_at).strftime("%A %d %B %Y, %H:%M %Z")
    return f"{event.title}\n{event.venue}\n{start}"


def booking_confirmed(booking: Booking) -> None:
    tickets = "\n".join(
        f"  - {ticket.ticket_number} ({ticket.booking_item.ticket_type.name})"
        for ticket in booking.tickets.select_related("booking_item__ticket_type")
    )
    send_notification(
        to=_recipient(booking),
        subject=f"Your tickets for {booking.event.title} — {booking.reference}",
        body=(
            f"Hello {booking.customer_name or 'there'},\n\n"
            f"Your booking {booking.reference} is confirmed.\n\n{_event_lines(booking)}\n\n"
            f"Tickets:\n{tickets}\n\nTotal paid: {booking.total_amount}\n\n"
            "Open your tickets in the app (or download the PDF) and present the QR code at the entrance."
        ),
    )


def booking_refunded(booking: Booking, *, reason: str) -> None:
    send_notification(
        to=_recipient(booking),
        subject=f"Refund for booking {booking.reference}",
        body=(
            f"Hello {booking.customer_name or 'there'},\n\n"
            f"Booking {booking.reference} for:\n{_event_lines(booking)}\n\n"
            f"has been refunded ({booking.total_amount}). Reason: {reason or 'not specified'}.\n"
            "Its tickets are no longer valid."
        ),
    )
