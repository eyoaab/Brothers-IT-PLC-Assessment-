from decimal import Decimal

from rest_framework import serializers

from .models import FinancialTransaction, PayoutAccount, PayoutRequest, PlatformSettings

_MONEY = {"max_digits": 14, "decimal_places": 2, "read_only": True}


class PlatformSettingsSerializer(serializers.ModelSerializer):
    platform_fee_percent = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=Decimal("0"), max_value=Decimal("100"), required=False
    )
    platform_fee_fixed = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False
    )
    minimum_payout_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0"), required=False
    )
    updated_by = serializers.EmailField(source="updated_by.email", read_only=True, default=None)

    class Meta:
        model = PlatformSettings
        fields = [
            "platform_fee_percent",
            "platform_fee_fixed",
            "minimum_payout_amount",
            "currency",
            "updated_by",
            "updated_at",
        ]
        read_only_fields = ["updated_by", "updated_at"]

    def validate_currency(self, value: str) -> str:
        if len(value) != 3 or not value.isalpha():
            raise serializers.ValidationError("Use a 3-letter ISO 4217 currency code.")
        return value.upper()


class BalanceSerializer(serializers.Serializer):
    currency = serializers.CharField()
    gross_revenue = serializers.DecimalField(**_MONEY)
    refunds = serializers.DecimalField(**_MONEY)
    platform_fees = serializers.DecimalField(**_MONEY)
    net_income = serializers.DecimalField(**_MONEY)
    paid_out = serializers.DecimalField(**_MONEY)
    pending_payouts = serializers.DecimalField(**_MONEY)
    ledger_balance = serializers.DecimalField(**_MONEY)
    available_balance = serializers.DecimalField(**_MONEY)


class OrganizerBalanceRowSerializer(BalanceSerializer):
    organizer_id = serializers.IntegerField()
    organization_name = serializers.CharField()


class FinancialTransactionSerializer(serializers.ModelSerializer):
    organizer_name = serializers.CharField(source="organizer.organization_name", read_only=True)
    booking_reference = serializers.CharField(source="booking.reference", read_only=True, default=None)
    sales_channel = serializers.CharField(source="booking.channel", read_only=True, default=None)

    class Meta:
        model = FinancialTransaction
        fields = [
            "id",
            "organizer",
            "organizer_name",
            "type",
            "amount",
            "booking",
            "booking_reference",
            "sales_channel",
            "payment",
            "payout_request",
            "description",
            "created_at",
        ]
        read_only_fields = fields


class PayoutAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayoutAccount
        fields = [
            "id",
            "method",
            "provider_name",
            "account_name",
            "account_number",
            "is_default",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        request = self.context["request"]
        provider = attrs.get("provider_name", getattr(self.instance, "provider_name", None))
        number = attrs.get("account_number", getattr(self.instance, "account_number", None))
        duplicates = PayoutAccount.objects.filter(
            organizer__user=request.user, provider_name__iexact=provider, account_number=number
        )
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError(
                {"account_number": "This payout account is already registered."}
            )
        return attrs


class PayoutRequestSerializer(serializers.ModelSerializer):
    organizer_name = serializers.CharField(source="organizer.organization_name", read_only=True)
    payout_account_detail = PayoutAccountSerializer(source="payout_account", read_only=True)
    reviewed_by = serializers.EmailField(source="reviewed_by.email", read_only=True, default=None)
    requested_at = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = PayoutRequest
        fields = [
            "id",
            "organizer",
            "organizer_name",
            "payout_account",
            "payout_account_detail",
            "amount",
            "status",
            "admin_notes",
            "reviewed_by",
            "reviewed_at",
            "requested_at",
        ]
        read_only_fields = fields


class PayoutRequestCreateSerializer(serializers.Serializer):
    payout_account = serializers.PrimaryKeyRelatedField(queryset=PayoutAccount.objects.none())
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None and request.user.is_authenticated:
            self.fields["payout_account"].queryset = PayoutAccount.objects.filter(
                organizer__user=request.user, is_active=True
            )


class PayoutReviewSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True, default="")
