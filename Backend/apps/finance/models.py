from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounts.models import OrganizerProfile
from apps.bookings.models import Booking, Payment
from apps.core.models import TimeStampedModel
from apps.core.money import money_field


class PlatformSettings(TimeStampedModel):
    """Singleton row holding platform-wide financial configuration."""

    SINGLETON_ID = 1

    platform_fee_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("5.00"),
        help_text="Percentage of each sale kept as fee.",
    )
    platform_fee_fixed = money_field(default=Decimal("0.00"), help_text="Fixed fee charged per ticket sold.")
    minimum_payout_amount = money_field(default=Decimal("100.00"))
    currency = models.CharField(max_length=3, default="ETB")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    class Meta:
        verbose_name = "platform settings"
        verbose_name_plural = "platform settings"
        constraints = [
            models.CheckConstraint(
                condition=Q(platform_fee_percent__gte=0, platform_fee_percent__lte=100),
                name="platform_fee_percent_range",
            ),
            models.CheckConstraint(
                condition=Q(platform_fee_fixed__gte=0), name="platform_fee_fixed_non_negative"
            ),
            models.CheckConstraint(
                condition=Q(minimum_payout_amount__gte=0), name="minimum_payout_non_negative"
            ),
        ]

    def __str__(self) -> str:
        return "Platform settings"

    def save(self, *args, **kwargs):
        self.pk = self.SINGLETON_ID
        super().save(*args, **kwargs)

    @classmethod
    def load(cls) -> "PlatformSettings":
        obj, _ = cls.objects.get_or_create(pk=cls.SINGLETON_ID)
        return obj


class TransactionType(models.TextChoices):
    TICKET_SALE = "ticket_sale", "Ticket sale"
    PLATFORM_FEE = "platform_fee", "Platform fee"
    PAYOUT = "payout", "Payout"
    REFUND = "refund", "Refund"
    FEE_REFUND = "fee_refund", "Platform fee refund"


class FinancialTransaction(models.Model):
    """Append-only ledger of everything that changes an organizer's balance.

    Amounts are signed from the organizer's point of view: sales are credits
    (+), platform fees and payouts are debits (-). A refund never edits the
    original rows; it adds an exact reversal (``refund`` = -sale,
    ``fee_refund`` = +fee). An organizer's balance is always ``SUM(amount)`` —
    it is never stored, so it cannot drift.
    """

    organizer = models.ForeignKey(OrganizerProfile, on_delete=models.PROTECT, related_name="transactions")
    type = models.CharField(max_length=16, choices=TransactionType.choices)
    amount = money_field()
    booking = models.ForeignKey(
        Booking, on_delete=models.PROTECT, null=True, blank=True, related_name="transactions"
    )
    payment = models.ForeignKey(
        Payment, on_delete=models.PROTECT, null=True, blank=True, related_name="transactions"
    )
    payout_request = models.ForeignKey(
        "PayoutRequest", on_delete=models.PROTECT, null=True, blank=True, related_name="transactions"
    )
    description = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["organizer", "type"], name="fin_tx_organizer_type_idx"),
            models.Index(fields=["organizer", "-created_at"], name="fin_tx_organizer_created_idx"),
        ]
        constraints = [
            # A sale is recorded once; a payout is paid once.
            models.UniqueConstraint(
                fields=["booking", "type"],
                condition=Q(booking__isnull=False),
                name="fin_tx_one_entry_per_booking_and_type",
            ),
            models.UniqueConstraint(
                fields=["payout_request"],
                condition=Q(payout_request__isnull=False),
                name="fin_tx_one_entry_per_payout",
            ),
            models.CheckConstraint(
                condition=(
                    Q(type="ticket_sale", amount__gte=0, booking__isnull=False)
                    | Q(type="platform_fee", amount__lte=0, booking__isnull=False)
                    | Q(type="payout", amount__lt=0, payout_request__isnull=False)
                    | Q(type="refund", amount__lte=0, booking__isnull=False)
                    | Q(type="fee_refund", amount__gte=0, booking__isnull=False)
                ),
                name="fin_tx_sign_and_source_match_type",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.get_type_display()} {self.amount}"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise RuntimeError("Ledger entries are immutable; record a new entry instead.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise RuntimeError("Ledger entries cannot be deleted.")


class PayoutMethod(models.TextChoices):
    BANK = "bank", "Bank transfer"
    MOBILE_MONEY = "mobile_money", "Mobile money"


class PayoutAccount(TimeStampedModel):
    organizer = models.ForeignKey(OrganizerProfile, on_delete=models.PROTECT, related_name="payout_accounts")
    method = models.CharField(max_length=16, choices=PayoutMethod.choices, default=PayoutMethod.BANK)
    provider_name = models.CharField(max_length=120, help_text="Bank or mobile money provider.")
    account_name = models.CharField(max_length=200)
    account_number = models.CharField(max_length=64)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-is_default", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["organizer"], condition=Q(is_default=True), name="payout_account_one_default"
            ),
            models.UniqueConstraint(
                fields=["organizer", "provider_name", "account_number"], name="payout_account_unique_number"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.provider_name} ••••{self.account_number[-4:]}"


class PayoutStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    CANCELLED = "cancelled", "Cancelled"


class PayoutRequest(TimeStampedModel):
    """An organizer's request to withdraw part of their balance.

    Pending requests reserve balance (so the same money cannot be requested
    twice); only approval writes a ``payout`` ledger entry.
    """

    organizer = models.ForeignKey(OrganizerProfile, on_delete=models.PROTECT, related_name="payout_requests")
    payout_account = models.ForeignKey(
        PayoutAccount, on_delete=models.PROTECT, related_name="payout_requests"
    )
    amount = money_field()
    status = models.CharField(max_length=16, choices=PayoutStatus.choices, default=PayoutStatus.PENDING)
    admin_notes = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="reviewed_payouts",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["organizer", "status"], name="payout_organizer_status_idx"),
            models.Index(fields=["status", "-created_at"], name="payout_status_created_idx"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="payout_amount_positive"),
        ]

    def __str__(self) -> str:
        return f"Payout #{self.pk} {self.amount} ({self.status})"
