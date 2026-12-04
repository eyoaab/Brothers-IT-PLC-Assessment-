from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from apps.accounts.models import User
from apps.events.models import Event
from apps.events.serializers import TicketTypePublicSerializer

from .models import PointOfSaleAccount, ScannerAccount


class AssignedEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = ["id", "title", "venue", "start_at", "end_at", "status"]
        read_only_fields = fields


class AssignedEventWithTicketTypesSerializer(AssignedEventSerializer):
    ticket_types = TicketTypePublicSerializer(many=True, read_only=True)

    class Meta(AssignedEventSerializer.Meta):
        fields = AssignedEventSerializer.Meta.fields + ["ticket_types"]
        read_only_fields = fields


class _OrganizerEventsField(serializers.PrimaryKeyRelatedField):
    """Only events owned by the requesting organizer can be assigned."""

    def get_queryset(self):
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return Event.objects.none()
        return Event.objects.filter(organizer__user=request.user)


class StaffAccountSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email")
    password = serializers.CharField(write_only=True, required=False, style={"input_type": "password"})
    is_active = serializers.BooleanField(source="user.is_active", required=False)
    last_login = serializers.DateTimeField(source="user.last_login", read_only=True)
    events = _OrganizerEventsField(many=True, required=False)
    event_details = AssignedEventSerializer(source="events", many=True, read_only=True)

    class Meta:
        fields = [
            "id",
            "email",
            "password",
            "display_name",
            "is_active",
            "last_login",
            "events",
            "event_details",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate_email(self, value: str) -> str:
        value = value.lower()
        if self.instance is not None:
            if value != self.instance.user.email:
                raise serializers.ValidationError("The login email of an account cannot be changed.")
            return value
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "A password is required for new accounts."})
        if attrs.get("password"):
            validate_password(attrs["password"])
        return attrs

    def to_service_kwargs(self) -> dict:
        """Flatten nested ``user.*`` sources into keyword arguments for the service layer."""
        data = dict(self.validated_data)
        user_data = data.pop("user", {})
        if "email" in user_data:
            data["email"] = user_data["email"]
        if "is_active" in user_data:
            data["is_active"] = user_data["is_active"]
        if self.instance is not None:
            data.pop("email", None)
        return data


class PointOfSaleAccountSerializer(StaffAccountSerializer):
    class Meta(StaffAccountSerializer.Meta):
        model = PointOfSaleAccount
        fields = StaffAccountSerializer.Meta.fields + ["location"]


class ScannerAccountSerializer(StaffAccountSerializer):
    class Meta(StaffAccountSerializer.Meta):
        model = ScannerAccount
