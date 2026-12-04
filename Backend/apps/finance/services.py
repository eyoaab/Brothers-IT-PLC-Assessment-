"""Financial use cases: recording sales, platform fees and payouts.

Payout operations lock the organizer's profile row first. That serializes all
balance-reducing operations of one organizer, so two concurrent requests can
never both spend the same available balance, and a payout can never be
approved twice.
"""

from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import OrganizerProfile, User
from apps.bookings.models import Booking, Payment
from apps.core.exceptions import ConflictError, DomainError, NotFoundError
from apps.core.money import ZERO, to_money
from apps.core.notifications import send_notification

from .models import (
    FinancialTransaction,
    PayoutAccount,
    PayoutRequest,
    PayoutStatus,
    PlatformSettings,
    TransactionType,
)
from .selectors import get_organizer_balance


def calculate_platform_fee(*, gross: Decimal, ticket_count: int, platform: PlatformSettings) -> Decimal:
    """Percentage of the gross plus a fixed amount per ticket, never more than the gross."""
    percentage_part = to_money(gross * platform.platform_fee_percent / Decimal("100"))
    fixed_part = to_money(platform.platform_fee_fixed * ticket_count)
    return min(percentage_part + fixed_part, to_money(gross))


def record_ticket_sale(
    *, booking: Booking, payment: Payment
) -> tuple[FinancialTransaction, FinancialTransaction]:
    """Write the ledger entries for a paid booking. Must run in the confirming transaction.

    The fee is computed with the settings in force *at the time of sale* and
    stored, so later fee changes never rewrite past earnings.
    """
    platform = PlatformSettings.load()
    organizer = booking.event.organizer
    gross = to_money(payment.amount)
    fee = calculate_platform_fee(gross=gross, ticket_count=booking.ticket_count, platform=platform)
    channel = booking.get_channel_display().lower()
    sale = FinancialTransaction.objects.create(
        organizer=organizer,
        type=TransactionType.TICKET_SALE,
        amount=gross,
        booking=booking,
        payment=payment,
        description=f"Ticket sale {booking.reference} ({channel})",
    )
    fee_entry = FinancialTransaction.objects.create(
        organizer=organizer,
        type=TransactionType.PLATFORM_FEE,
        amount=-fee,
        booking=booking,
        payment=payment,
        description=(
            f"Platform fee {platform.platform_fee_percent}% + {platform.platform_fee_fixed}/ticket "
            f"on {booking.reference}"
        ),
    )
    return sale, fee_entry


def record_refund(*, booking: Booking, payment: Payment) -> tuple[FinancialTransaction, FinancialTransaction]:
    """Reverse a booking's sale exactly: the sale amount is debited and the
    platform fee charged on it is credited back to the organizer."""
    original = dict(booking.transactions.values_list("type", "amount"))
    if TransactionType.TICKET_SALE not in original:
        raise ConflictError("This booking has no recorded sale to refund.", code="sale_not_recorded")
    organizer = booking.event.organizer
    refund = FinancialTransaction.objects.create(
        organizer=organizer,
        type=TransactionType.REFUND,
        amount=-original[TransactionType.TICKET_SALE],
        booking=booking,
        payment=payment,
        description=f"Refund of {booking.reference}",
    )
    fee_refund = FinancialTransaction.objects.create(
        organizer=organizer,
        type=TransactionType.FEE_REFUND,
        amount=-original.get(TransactionType.PLATFORM_FEE, ZERO),
        booking=booking,
        payment=payment,
        description=f"Platform fee returned on refund of {booking.reference}",
    )
    return refund, fee_refund


def _notify_payout_reviewed(payout: PayoutRequest) -> None:
    send_notification(
        to=payout.organizer.user.email,
        subject=f"Payout request #{payout.pk} {payout.status}",
        body=(
            f"Your payout request #{payout.pk} for {payout.amount} to {payout.payout_account} "
            f"was {payout.status}.\n\nNotes from the administrator: {payout.admin_notes or '—'}"
        ),
    )


def _lock_organizer(organizer_id: int) -> OrganizerProfile:
    return OrganizerProfile.objects.select_for_update().get(pk=organizer_id)


def request_payout(
    *, organizer: OrganizerProfile, payout_account: PayoutAccount, amount: Decimal
) -> PayoutRequest:
    amount = to_money(amount)
    with transaction.atomic():
        organizer = _lock_organizer(organizer.pk)
        if payout_account.organizer_id != organizer.pk or not payout_account.is_active:
            raise DomainError("Choose one of your active payout accounts.", code="invalid_payout_account")
        if amount <= ZERO:
            raise DomainError("The payout amount must be positive.", code="invalid_amount")
        minimum = PlatformSettings.load().minimum_payout_amount
        if amount < minimum:
            raise DomainError(
                f"The minimum payout amount is {minimum}.",
                code="below_minimum_payout",
                details={"minimum_payout_amount": str(minimum)},
            )
        balance = get_organizer_balance(organizer)
        if amount > balance.available_balance:
            raise DomainError(
                "The requested amount exceeds your available balance.",
                code="insufficient_balance",
                details={"available_balance": str(balance.available_balance)},
            )
        return PayoutRequest.objects.create(organizer=organizer, payout_account=payout_account, amount=amount)


def _lock_pending_payout(payout_id: int) -> PayoutRequest:
    """Lock the owning organizer, then the payout, and insist it is still pending."""
    organizer_id = PayoutRequest.objects.filter(pk=payout_id).values_list("organizer_id", flat=True).first()
    if organizer_id is None:
        raise NotFoundError("Payout request not found.", code="payout_not_found")
    _lock_organizer(organizer_id)
    payout = PayoutRequest.objects.select_for_update().get(pk=payout_id)
    if payout.status != PayoutStatus.PENDING:
        raise ConflictError(
            f"This payout request is already {payout.status}.",
            code="payout_already_processed",
            details={"status": payout.status},
        )
    return payout


def _close_review(payout: PayoutRequest, *, status: str, reviewer: User, notes: str) -> None:
    payout.status = status
    payout.reviewed_by = reviewer
    payout.reviewed_at = timezone.now()
    payout.admin_notes = notes
    payout.save(update_fields=["status", "reviewed_by", "reviewed_at", "admin_notes", "updated_at"])


def approve_payout(*, payout_id: int, reviewer: User, notes: str = "") -> PayoutRequest:
    """Approve a pending request and debit the organizer's ledger exactly once."""
    with transaction.atomic():
        payout = _lock_pending_payout(payout_id)
        balance = get_organizer_balance(payout.organizer)
        if payout.amount > balance.ledger_balance:
            raise ConflictError(
                "The organizer's balance no longer covers this payout.",
                code="insufficient_balance",
                details={"ledger_balance": str(balance.ledger_balance)},
            )
        _close_review(payout, status=PayoutStatus.APPROVED, reviewer=reviewer, notes=notes)
        FinancialTransaction.objects.create(
            organizer=payout.organizer,
            type=TransactionType.PAYOUT,
            amount=-payout.amount,
            payout_request=payout,
            description=f"Payout #{payout.pk} to {payout.payout_account}",
        )
        _notify_payout_reviewed(payout)
    return payout


def reject_payout(*, payout_id: int, reviewer: User, notes: str = "") -> PayoutRequest:
    """Reject a pending request. Nothing is written to the ledger, so the balance is untouched."""
    with transaction.atomic():
        payout = _lock_pending_payout(payout_id)
        _close_review(payout, status=PayoutStatus.REJECTED, reviewer=reviewer, notes=notes)
        _notify_payout_reviewed(payout)
    return payout


def cancel_payout(*, payout_id: int, organizer: OrganizerProfile) -> PayoutRequest:
    if not PayoutRequest.objects.filter(pk=payout_id, organizer=organizer).exists():
        raise NotFoundError("Payout request not found.", code="payout_not_found")
    with transaction.atomic():
        payout = _lock_pending_payout(payout_id)
        payout.status = PayoutStatus.CANCELLED
        payout.save(update_fields=["status", "updated_at"])
    return payout


@transaction.atomic
def save_payout_account(account: PayoutAccount) -> PayoutAccount:
    """Persist a payout account, keeping at most one default per organizer."""
    _lock_organizer(account.organizer_id)
    has_default = PayoutAccount.objects.filter(organizer_id=account.organizer_id, is_default=True)
    if account.pk:
        has_default = has_default.exclude(pk=account.pk)
    if account.is_default:
        has_default.update(is_default=False)
    elif not has_default.exists() and account.is_active:
        account.is_default = True  # the first account becomes the default
    account.save()
    return account


def update_platform_settings(*, updated_by: User, **changes) -> PlatformSettings:
    with transaction.atomic():
        platform = PlatformSettings.load()
        platform = PlatformSettings.objects.select_for_update().get(pk=platform.pk)
        for field, value in changes.items():
            setattr(platform, field, value)
        platform.updated_by = updated_by
        platform.save()
    return platform
