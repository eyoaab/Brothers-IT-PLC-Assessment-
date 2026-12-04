import secrets

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.core.models import TimeStampedModel
from apps.core.money import money_field
from apps.events.models import Event, TicketType
from apps.staff.models import PointOfSaleAccount

_REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no ambiguous 0/O, 1/I


def generate_reference(prefix: str, length: int = 10) -> str:
    return f"{prefix}-" + "".join(secrets.choice(_REFERENCE_ALPHABET) for _ in range(length))


class SalesChannel(models.TextChoices):
    ONLINE = "online", "Online"
    POINT_OF_SALE = "pos", "Point of sale"


class BookingStatus(models.TextChoices):
    PENDING = "pending", "Pending payment"
    CONFIRMED = "confirmed", "Confirmed"
    CANCELLED = "cancelled", "Cancelled"
    EXPIRED = "expired", "Expired"
    REFUNDED = "refunded", "Refunded"


class Booking(TimeStampedModel):
    """An order of one or more tickets for a single event.

    Online bookings are created ``pending`` and hold inventory until
    ``expires_at``; a successful payment confirms them. Point-of-sale bookings
    are created ``confirmed`` because cash is collected on the spot.
    """

    reference = models.CharField(max_length=16, unique=True, editable=False)
    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="bookings")
    channel = models.CharField(max_length=8, choices=SalesChannel.choices)
    status = models.CharField(max_length=16, choices=BookingStatus.choices, default=BookingStatus.PENDING)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="bookings"
    )
    customer_name = models.CharField(max_length=200, blank=True)
    customer_email = models.EmailField(blank=True)
    customer_phone = models.CharField(max_length=32, blank=True)
    point_of_sale = models.ForeignKey(
        PointOfSaleAccount, on_delete=models.PROTECT, null=True, blank=True, related_name="sales"
    )
    total_amount = money_field()
    expires_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["event", "status"], name="booking_event_status_idx"),
            models.Index(fields=["customer", "-created_at"], name="booking_customer_idx"),
            models.Index(fields=["point_of_sale", "-created_at"], name="booking_pos_idx"),
            models.Index(fields=["status", "expires_at"], name="booking_status_expiry_idx"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(total_amount__gte=0), name="booking_total_non_negative"),
            # Online bookings belong to an attendee account; POS bookings to a sales desk.
            models.CheckConstraint(
                condition=(
                    Q(channel=SalesChannel.ONLINE, customer__isnull=False, point_of_sale__isnull=True)
                    | Q(channel=SalesChannel.POINT_OF_SALE, point_of_sale__isnull=False)
                ),
                name="booking_channel_matches_seller",
            ),
        ]

    def __str__(self) -> str:
        return self.reference

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = generate_reference("BK")
        super().save(*args, **kwargs)

    @property
    def is_hold_expired(self) -> bool:
        return (
            self.status == BookingStatus.PENDING
            and self.expires_at is not None
            and self.expires_at <= timezone.now()
        )

    @property
    def ticket_count(self) -> int:
        return sum(item.quantity for item in self.items.all())


class BookingItem(models.Model):
    """One ticket type line of a booking. ``unit_price`` is the price charged at
    purchase time, so later price changes never rewrite history."""

    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="items")
    ticket_type = models.ForeignKey(TicketType, on_delete=models.PROTECT, related_name="booking_items")
    quantity = models.PositiveIntegerField()
    unit_price = money_field()

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["booking", "ticket_type"], name="booking_item_unique_ticket_type"
            ),
            models.CheckConstraint(condition=Q(quantity__gte=1), name="booking_item_quantity_positive"),
            models.CheckConstraint(condition=Q(unit_price__gte=0), name="booking_item_price_non_negative"),
        ]

    def __str__(self) -> str:
        return f"{self.quantity} x {self.ticket_type_id} @ {self.unit_price}"

    @property
    def subtotal(self):
        return self.unit_price * self.quantity


class PaymentMethod(models.TextChoices):
    ONLINE = "online", "Online (simulated)"
    CASH = "cash", "Cash"


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    SUCCEEDED = "succeeded", "Succeeded"
    FAILED = "failed", "Failed"
    REFUNDED = "refunded", "Refunded"


class Payment(TimeStampedModel):
    """A payment attempt for a booking. Rows are never deleted: failed attempts stay as history."""

    reference = models.CharField(max_length=16, unique=True, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.PROTECT, related_name="payments")
    method = models.CharField(max_length=8, choices=PaymentMethod.choices)
    status = models.CharField(max_length=16, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    amount = money_field()
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="recorded_payments",
    )
    processed_at = models.DateTimeField(null=True, blank=True)
    failure_reason = models.CharField(max_length=255, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)
    refund_reason = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gte=0), name="payment_amount_non_negative"),
            # A booking can be paid at most once, and has at most one open attempt.
            models.UniqueConstraint(
                fields=["booking"], condition=Q(status="succeeded"), name="payment_one_success_per_booking"
            ),
            models.UniqueConstraint(
                fields=["booking"], condition=Q(status="pending"), name="payment_one_pending_per_booking"
            ),
        ]

    def __str__(self) -> str:
        return self.reference

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = generate_reference("PAY")
        super().save(*args, **kwargs)
