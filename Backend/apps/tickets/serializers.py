from django.urls import reverse
from rest_framework import serializers

from . import qr
from .models import Ticket, TicketCheckIn


class TicketEventSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    venue = serializers.CharField()
    start_at = serializers.DateTimeField()
    end_at = serializers.DateTimeField()
    status = serializers.CharField()


class TicketSerializer(serializers.ModelSerializer):
    """An electronic ticket. ``qr_code`` is the value encoded in the QR image."""

    qr_code = serializers.CharField(source="qr_token", read_only=True)
    event = TicketEventSerializer(source="booking.event", read_only=True)
    ticket_type = serializers.CharField(source="booking_item.ticket_type.name", read_only=True)
    booking_reference = serializers.CharField(source="booking.reference", read_only=True)
    holder_name = serializers.CharField(source="booking.customer_name", read_only=True)
    checked_in_at = serializers.SerializerMethodField()
    qr_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = [
            "id",
            "ticket_number",
            "qr_code",
            "status",
            "event",
            "ticket_type",
            "booking_reference",
            "holder_name",
            "checked_in_at",
            "qr_image_url",
            "created_at",
        ]
        read_only_fields = fields

    def get_checked_in_at(self, obj: Ticket) -> str | None:
        check_in = getattr(obj, "check_in", None)
        return check_in.checked_in_at.isoformat() if check_in else None

    def get_qr_image_url(self, obj: Ticket) -> str:
        path = reverse("ticket-qr", kwargs={"pk": obj.pk})
        request = self.context.get("request")
        return request.build_absolute_uri(path) if request else path


class TicketDetailSerializer(TicketSerializer):
    qr_svg = serializers.SerializerMethodField(
        help_text="QR code as an SVG data URI, ready for an <img> tag."
    )

    class Meta(TicketSerializer.Meta):
        fields = [*TicketSerializer.Meta.fields, "qr_svg"]
        read_only_fields = fields

    def get_qr_svg(self, obj: Ticket) -> str:
        return qr.render_svg_data_uri(obj.qr_token)


class TicketValidationRequestSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=128, help_text="Scanned QR value or typed ticket number.")


class TicketValidationResultSerializer(serializers.Serializer):
    result = serializers.CharField()
    message = serializers.CharField()
    checked_in_at = serializers.DateTimeField()
    ticket = TicketSerializer()


class CheckInSerializer(serializers.ModelSerializer):
    ticket_number = serializers.CharField(source="ticket.ticket_number")
    ticket_type = serializers.CharField(source="ticket.booking_item.ticket_type.name")
    holder_name = serializers.CharField(source="ticket.booking.customer_name")
    event = serializers.IntegerField(source="ticket.booking.event_id")
    event_title = serializers.CharField(source="ticket.booking.event.title")
    scanner = serializers.CharField(source="scanner.display_name")

    class Meta:
        model = TicketCheckIn
        fields = [
            "id",
            "ticket_number",
            "ticket_type",
            "holder_name",
            "event",
            "event_title",
            "scanner",
            "checked_in_at",
        ]
        read_only_fields = fields
