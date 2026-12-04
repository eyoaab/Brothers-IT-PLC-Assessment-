"""Balance and reporting queries. Every figure is derived from ledger rows."""

from dataclasses import dataclass
from decimal import Decimal

from django.db.models import DecimalField, OuterRef, QuerySet, Subquery, Sum, Value
from django.db.models.functions import Coalesce

from apps.accounts.models import OrganizerProfile, Role, User

from .models import FinancialTransaction, PayoutRequest, PayoutStatus, TransactionType

_MONEY = DecimalField(max_digits=14, decimal_places=2)
_ZERO = Value(Decimal("0.00"), output_field=_MONEY)


def _sum_subquery(queryset: QuerySet, field: str = "amount") -> Coalesce:
    total = (
        queryset.filter(organizer=OuterRef("pk"))
        .order_by()
        .values("organizer")
        .annotate(total=Sum(field))
        .values("total")
    )
    return Coalesce(Subquery(total, output_field=_MONEY), _ZERO, output_field=_MONEY)


def organizers_with_balances() -> QuerySet[OrganizerProfile]:
    """Organizers annotated with ledger totals, in a single query (no N+1)."""
    ledger = FinancialTransaction.objects
    payouts = PayoutRequest.objects
    return OrganizerProfile.objects.select_related("user").annotate(
        gross_revenue=_sum_subquery(ledger.filter(type=TransactionType.TICKET_SALE)),
        fee_entries=_sum_subquery(ledger.filter(type=TransactionType.PLATFORM_FEE)),
        payout_entries=_sum_subquery(ledger.filter(type=TransactionType.PAYOUT)),
        pending_payouts=_sum_subquery(payouts.filter(status=PayoutStatus.PENDING)),
    )


@dataclass(frozen=True)
class OrganizerBalance:
    gross_revenue: Decimal
    platform_fees: Decimal
    net_income: Decimal
    paid_out: Decimal
    pending_payouts: Decimal
    ledger_balance: Decimal
    available_balance: Decimal

    @classmethod
    def from_annotated(cls, organizer: OrganizerProfile) -> "OrganizerBalance":
        gross = organizer.gross_revenue
        fees = -organizer.fee_entries
        paid_out = -organizer.payout_entries
        net = gross - fees
        ledger_balance = net - paid_out
        return cls(
            gross_revenue=gross,
            platform_fees=fees,
            net_income=net,
            paid_out=paid_out,
            pending_payouts=organizer.pending_payouts,
            ledger_balance=ledger_balance,
            available_balance=ledger_balance - organizer.pending_payouts,
        )


def get_organizer_balance(organizer: OrganizerProfile) -> OrganizerBalance:
    """Gross sales minus platform fees minus approved payouts.

    ``available_balance`` additionally subtracts pending payout requests,
    which is the most an organizer may request right now.
    """
    return OrganizerBalance.from_annotated(organizers_with_balances().get(pk=organizer.pk))


def transactions_visible_to(user: User) -> QuerySet[FinancialTransaction]:
    transactions = FinancialTransaction.objects.select_related("organizer", "booking", "payout_request")
    match user.role:
        case Role.ADMIN:
            return transactions
        case Role.ORGANIZER:
            return transactions.filter(organizer__user=user)
        case _:
            return transactions.none()


def payout_requests_visible_to(user: User) -> QuerySet[PayoutRequest]:
    requests = PayoutRequest.objects.select_related("organizer", "payout_account", "reviewed_by")
    match user.role:
        case Role.ADMIN:
            return requests
        case Role.ORGANIZER:
            return requests.filter(organizer__user=user)
        case _:
            return requests.none()
