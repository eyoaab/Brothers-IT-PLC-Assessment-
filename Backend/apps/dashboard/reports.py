"""CSV exports of sales and ledger records, streamed row by row."""

import csv
from collections.abc import Iterable, Iterator
from decimal import Decimal
from typing import Any

from django.db.models import DecimalField, IntegerField, OuterRef, QuerySet, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.http import StreamingHttpResponse
from django.utils import timezone

from apps.accounts.models import Role, User
from apps.bookings.models import Booking, BookingItem, BookingStatus
from apps.finance.models import FinancialTransaction, TransactionType

_MONEY = DecimalField(max_digits=14, decimal_places=2)
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _safe(value: Any) -> Any:
    """Neutralize spreadsheet formula injection in user-provided text."""
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value


class _Echo:
    def write(self, value: str) -> str:
        return value


def csv_response(header: list[str], rows: Iterable[list[Any]], filename: str) -> StreamingHttpResponse:
    writer = csv.writer(_Echo())

    def stream() -> Iterator[str]:
        yield writer.writerow(header)
        for row in rows:
            yield writer.writerow([_safe(cell) for cell in row])

    stamp = timezone.now().strftime("%Y%m%d-%H%M")
    response = StreamingHttpResponse(stream(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}-{stamp}.csv"'
    response["Cache-Control"] = "private, no-store"
    return response


def _ledger_sum(*types: str) -> Coalesce:
    entries = FinancialTransaction.objects.filter(booking=OuterRef("pk"))
    if types:
        entries = entries.filter(type__in=types)
    total = entries.order_by().values("booking").annotate(total=Sum("amount")).values("total")
    return Coalesce(Subquery(total, output_field=_MONEY), Value(Decimal("0.00")), output_field=_MONEY)


def sales_for(user: User) -> QuerySet[Booking]:
    """Paid (and later refunded) bookings the user may report on, with money columns from the ledger."""
    bookings = Booking.objects.filter(status__in=[BookingStatus.CONFIRMED, BookingStatus.REFUNDED])
    if user.role == Role.ORGANIZER:
        bookings = bookings.filter(event__organizer__user=user)
    elif user.role != Role.ADMIN:
        bookings = bookings.none()
    tickets = (
        BookingItem.objects.filter(booking=OuterRef("pk"))
        .order_by()
        .values("booking")
        .annotate(n=Sum("quantity"))
        .values("n")
    )
    return (
        bookings.select_related("event__organizer", "point_of_sale")
        .annotate(
            ticket_quantity=Coalesce(Subquery(tickets, output_field=IntegerField()), 0),
            platform_fee=_ledger_sum(TransactionType.PLATFORM_FEE),
            refunded=_ledger_sum(TransactionType.REFUND),
            fee_returned=_ledger_sum(TransactionType.FEE_REFUND),
            net_to_organizer=_ledger_sum(),
        )
        .order_by("created_at", "pk")
    )


SALES_HEADER = [
    "booking_reference",
    "created_at",
    "confirmed_at",
    "event_id",
    "event_title",
    "organizer",
    "channel",
    "point_of_sale",
    "customer_name",
    "customer_email",
    "tickets",
    "status",
    "gross_amount",
    "platform_fee",
    "refunded_amount",
    "fee_returned",
    "net_to_organizer",
]


def sales_rows(bookings: QuerySet[Booking]) -> Iterator[list[Any]]:
    for booking in bookings.iterator(chunk_size=500):
        yield [
            booking.reference,
            booking.created_at.isoformat(),
            booking.confirmed_at.isoformat() if booking.confirmed_at else "",
            booking.event_id,
            booking.event.title,
            booking.event.organizer.organization_name,
            booking.channel,
            booking.point_of_sale.display_name if booking.point_of_sale else "",
            booking.customer_name,
            booking.customer_email,
            booking.ticket_quantity,
            booking.status,
            booking.total_amount,
            -booking.platform_fee,
            -booking.refunded,
            booking.fee_returned,
            booking.net_to_organizer,
        ]


TRANSACTIONS_HEADER = [
    "created_at",
    "organizer",
    "type",
    "amount",
    "booking_reference",
    "channel",
    "payout_request",
    "description",
]


def transaction_rows(transactions: QuerySet[FinancialTransaction]) -> Iterator[list[Any]]:
    for entry in (
        transactions.select_related("organizer", "booking")
        .order_by("created_at", "pk")
        .iterator(chunk_size=500)
    ):
        yield [
            entry.created_at.isoformat(),
            entry.organizer.organization_name,
            entry.type,
            entry.amount,
            entry.booking.reference if entry.booking else "",
            entry.booking.channel if entry.booking else "",
            entry.payout_request_id or "",
            entry.description,
        ]
