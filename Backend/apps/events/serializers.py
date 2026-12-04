from decimal import Decimal

from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Event, TicketType


class OrganizerSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    organization_name = serializers.CharField()


class TicketTypePublicSerializer(serializers.ModelSerializer):
    """What attendees, POS and scanners may see about a ticket type."""

    quantity_available = serializers.IntegerField(read_only=True)
    is_on_sale = serializers.SerializerMethodField()

    class Meta:
        model = TicketType
        fields = [
            "id",
            "event",
            "name",
            "description",
            "price",
            "max_per_purchase",
            "sale_start_at",
            "sale_end_at",
            "quantity_available",
            "is_on_sale",
        ]
        read_only_fields = fields

    def get_is_on_sale(self, obj: TicketType) -> bool:
        return obj.is_on_sale()


class TicketTypeManageSerializer(TicketTypePublicSerializer):
    """Full view and write model for the owning organizer."""

    price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.00"))
    quantity_total = serializers.IntegerField(min_value=1)
    max_per_purchase = serializers.IntegerField(min_value=1, max_value=100, default=10)

    class Meta(TicketTypePublicSerializer.Meta):
        fields = [
            *TicketTypePublicSerializer.Meta.fields,
            "quantity_total",
            "quantity_sold",
            "quantity_reserved",
        ]
        read_only_fields = [
            "id",
            "event",
            "quantity_sold",
            "quantity_reserved",
            "quantity_available",
            "is_on_sale",
        ]

    def validate(self, attrs):
        event = self.context["event"]
        start = attrs.get("sale_start_at", getattr(self.instance, "sale_start_at", None))
        end = attrs.get("sale_end_at", getattr(self.instance, "sale_end_at", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"sale_end_at": "Sale end must be after sale start."})
        if end and end > event.end_at:
            raise serializers.ValidationError({"sale_end_at": "Ticket sales must end before the event ends."})
        name = attrs.get("name")
        if name:
            clash = TicketType.objects.filter(event=event, name__iexact=name)
            if self.instance:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                raise serializers.ValidationError(
                    {"name": "This event already has a ticket type with that name."}
                )
        return attrs


class EventSerializer(serializers.ModelSerializer):
    organizer = OrganizerSummarySerializer(read_only=True)
    min_price = serializers.SerializerMethodField()
    tickets_available = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "description",
            "category",
            "venue",
            "start_at",
            "end_at",
            "image",
            "status",
            "organizer",
            "min_price",
            "tickets_available",
            "published_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "organizer",
            "published_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        ]

    @extend_schema_field(serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True))
    def get_min_price(self, obj: Event) -> Decimal | None:
        if hasattr(obj, "min_price"):
            value = obj.min_price
        else:
            value = min((tt.price for tt in obj.ticket_types.all()), default=None)
        return None if value is None else f"{value:.2f}"

    def get_tickets_available(self, obj: Event) -> int:
        if hasattr(obj, "tickets_available"):
            return obj.tickets_available
        return sum(tt.quantity_available for tt in obj.ticket_types.all())

    def validate(self, attrs):
        start = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end = attrs.get("end_at", getattr(self.instance, "end_at", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_at": "End date must be after the start date."})
        if "start_at" in attrs and attrs["start_at"] <= timezone.now():
            raise serializers.ValidationError({"start_at": "Start date must be in the future."})
        return attrs


class EventCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class EventDetailSerializer(EventSerializer):
    ticket_types = TicketTypePublicSerializer(many=True, read_only=True)

    class Meta(EventSerializer.Meta):
        fields = [*EventSerializer.Meta.fields, "ticket_types"]
        read_only_fields = [*EventSerializer.Meta.read_only_fields, "ticket_types"]


class EventCancellationResultSerializer(EventDetailSerializer):
    refunded_bookings = serializers.IntegerField(read_only=True)

    class Meta(EventDetailSerializer.Meta):
        fields = [*EventDetailSerializer.Meta.fields, "refunded_bookings"]
        read_only_fields = fields
