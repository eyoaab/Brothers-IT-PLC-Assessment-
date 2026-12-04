from rest_framework import serializers

from apps.tickets.serializers import TicketSerializer

from .models import Booking, BookingItem, Payment
from .services import OrderLine, WalkInCustomer


class BookingEventSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    venue = serializers.CharField()
    start_at = serializers.DateTimeField()
    end_at = serializers.DateTimeField()
    status = serializers.CharField()


class BookingItemSerializer(serializers.ModelSerializer):
    ticket_type_name = serializers.CharField(source="ticket_type.name", read_only=True)
    subtotal = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = BookingItem
        fields = ["id", "ticket_type", "ticket_type_name", "quantity", "unit_price", "subtotal"]
        read_only_fields = fields


class PaymentSerializer(serializers.ModelSerializer):
    booking_reference = serializers.CharField(source="booking.reference", read_only=True)
    booking_status = serializers.CharField(source="booking.status", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "reference",
            "booking",
            "booking_reference",
            "booking_status",
            "method",
            "status",
            "amount",
            "failure_reason",
            "refunded_at",
            "refund_reason",
            "processed_at",
            "created_at",
        ]
        read_only_fields = fields


class BookingSerializer(serializers.ModelSerializer):
    event = BookingEventSerializer(read_only=True)
    items = BookingItemSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)
    point_of_sale_name = serializers.CharField(
        source="point_of_sale.display_name", read_only=True, default=None
    )
    ticket_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "reference",
            "event",
            "channel",
            "status",
            "customer_name",
            "customer_email",
            "customer_phone",
            "point_of_sale",
            "point_of_sale_name",
            "items",
            "ticket_count",
            "total_amount",
            "payments",
            "expires_at",
            "confirmed_at",
            "cancelled_at",
            "refunded_at",
            "created_at",
        ]
        read_only_fields = fields


class BookingDetailSerializer(BookingSerializer):
    tickets = TicketSerializer(many=True, read_only=True)

    class Meta(BookingSerializer.Meta):
        fields = [*BookingSerializer.Meta.fields, "tickets"]
        read_only_fields = fields


class OrderLineSerializer(serializers.Serializer):
    ticket_type = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=100)


class OrderSerializer(serializers.Serializer):
    """An order request. Deliberately has no price fields: totals are server-side."""

    event = serializers.IntegerField(min_value=1)
    items = OrderLineSerializer(many=True, allow_empty=False)

    def validate_items(self, items):
        ids = [item["ticket_type"] for item in items]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Each ticket type may appear only once.")
        return items

    def order_lines(self) -> list[OrderLine]:
        return [OrderLine(item["ticket_type"], item["quantity"]) for item in self.validated_data["items"]]


class PosSaleSerializer(OrderSerializer):
    customer_name = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    customer_email = serializers.EmailField(required=False, allow_blank=True, default="")
    customer_phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")

    def walk_in_customer(self) -> WalkInCustomer:
        data = self.validated_data
        return WalkInCustomer(data["customer_name"], data["customer_email"], data["customer_phone"])


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class SimulatePaymentSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=["success", "failure"])
