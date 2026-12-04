from django.db import models
from django.db.models import F, Min, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.accounts.models import OrganizerProfile
from apps.core.models import TimeStampedModel
from apps.core.money import money_field


class EventCategory(models.TextChoices):
    CONCERT = "concert", "Concert"
    CONFERENCE = "conference", "Conference"
    WORKSHOP = "workshop", "Workshop"
    SPORTS = "sports", "Sports"
    OTHER = "other", "Other"


class EventStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    PUBLISHED = "published", "Published"
    CANCELLED = "cancelled", "Cancelled"


class EventQuerySet(models.QuerySet):
    def published(self) -> "EventQuerySet":
        return self.filter(status=EventStatus.PUBLISHED)

    def owned_by(self, organizer: OrganizerProfile) -> "EventQuerySet":
        return self.filter(organizer=organizer)

    def with_ticket_summary(self) -> "EventQuerySet":
        """Annotate the cheapest price and the number of tickets still available."""
        return self.annotate(
            min_price=Min("ticket_types__price"),
            tickets_available=Coalesce(
                Sum(
                    F("ticket_types__quantity_total")
                    - F("ticket_types__quantity_sold")
                    - F("ticket_types__quantity_reserved")
                ),
                0,
            ),
        )


class Event(TimeStampedModel):
    organizer = models.ForeignKey(OrganizerProfile, on_delete=models.PROTECT, related_name="events")
    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(max_length=16, choices=EventCategory.choices, db_index=True)
    venue = models.CharField(max_length=255)
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    image = models.ImageField(upload_to="events/%Y/%m/", blank=True, null=True)
    status = models.CharField(max_length=16, choices=EventStatus.choices, default=EventStatus.DRAFT)
    published_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    objects = EventQuerySet.as_manager()

    class Meta:
        ordering = ["start_at", "id"]
        indexes = [
            models.Index(fields=["status", "start_at"], name="event_status_start_idx"),
            models.Index(fields=["organizer", "status"], name="event_organizer_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(end_at__gt=F("start_at")), name="event_end_after_start"),
        ]

    def __str__(self) -> str:
        return self.title

    @property
    def is_published(self) -> bool:
        return self.status == EventStatus.PUBLISHED

    @property
    def is_cancelled(self) -> bool:
        return self.status == EventStatus.CANCELLED

    @property
    def has_ended(self) -> bool:
        return self.end_at <= timezone.now()


class TicketType(TimeStampedModel):
    """A purchasable ticket category of an event, e.g. Regular or VIP.

    Inventory is tracked with two counters guarded by database constraints:
    ``quantity_reserved`` holds tickets of unpaid online bookings and
    ``quantity_sold`` counts paid tickets. They can never exceed the total.
    """

    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="ticket_types")
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=500, blank=True)
    price = money_field()
    quantity_total = models.PositiveIntegerField()
    quantity_sold = models.PositiveIntegerField(default=0)
    quantity_reserved = models.PositiveIntegerField(default=0)
    sale_start_at = models.DateTimeField()
    sale_end_at = models.DateTimeField()
    max_per_purchase = models.PositiveSmallIntegerField(default=10)

    class Meta:
        ordering = ["price", "id"]
        constraints = [
            models.UniqueConstraint(fields=["event", "name"], name="ticket_type_unique_name_per_event"),
            models.CheckConstraint(condition=Q(price__gte=0), name="ticket_type_price_non_negative"),
            models.CheckConstraint(
                condition=Q(quantity_total__gte=F("quantity_sold") + F("quantity_reserved")),
                name="ticket_type_inventory_within_total",
            ),
            models.CheckConstraint(
                condition=Q(sale_end_at__gt=F("sale_start_at")), name="ticket_type_sale_end_after_start"
            ),
            models.CheckConstraint(
                condition=Q(max_per_purchase__gte=1), name="ticket_type_max_per_purchase_min_1"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.event} — {self.name}"

    @property
    def quantity_available(self) -> int:
        return self.quantity_total - self.quantity_sold - self.quantity_reserved

    def is_on_sale(self, at=None) -> bool:
        at = at or timezone.now()
        return self.sale_start_at <= at < self.sale_end_at
