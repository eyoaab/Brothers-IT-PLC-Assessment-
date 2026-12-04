import secrets

from django.db import models
from django.utils import timezone

from apps.bookings.models import Booking, BookingItem, generate_reference
from apps.core.models import TimeStampedModel
from apps.staff.models import ScannerAccount


def generate_ticket_number() -> str:
    return generate_reference("TKT", length=12)


def generate_qr_token() -> str:
    """An unguessable, opaque identifier. It is the only thing encoded in the QR code:
    no customer, payment or event data can be read from a ticket image."""
    return secrets.token_urlsafe(24)


class TicketStatus(models.TextChoices):
    VALID = "valid", "Valid"
    USED = "used", "Used"
    CANCELLED = "cancelled", "Cancelled"


class Ticket(TimeStampedModel):
    """One admission. Issued only when its booking is confirmed (paid)."""

    ticket_number = models.CharField(
        max_length=20, unique=True, default=generate_ticket_number, editable=False
    )
    qr_token = models.CharField(max_length=64, unique=True, default=generate_qr_token, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.PROTECT, related_name="tickets")
    booking_item = models.ForeignKey(BookingItem, on_delete=models.PROTECT, related_name="tickets")
    status = models.CharField(
        max_length=16, choices=TicketStatus.choices, default=TicketStatus.VALID, db_index=True
    )

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return self.ticket_number


class TicketCheckIn(models.Model):
    """Attendance record. The one-to-one link makes a second check-in of the
    same ticket impossible at the database level."""

    ticket = models.OneToOneField(Ticket, on_delete=models.PROTECT, related_name="check_in")
    scanner = models.ForeignKey(ScannerAccount, on_delete=models.PROTECT, related_name="check_ins")
    checked_in_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["-checked_in_at"]

    def __str__(self) -> str:
        return f"{self.ticket} @ {self.checked_in_at:%Y-%m-%d %H:%M}"
