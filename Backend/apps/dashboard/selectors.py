"""Dashboard figures. Every number is aggregated from database records:
sales from confirmed bookings, money from the ledger, attendance from check-ins."""

from dataclasses import asdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

from django.db.models import Count, DecimalField, F, Q, QuerySet, Sum
from django.db.models.functions import Coalesce, TruncDate, TruncWeek
from django.utils import timezone

from apps.accounts.models import OrganizerProfile, OrganizerStatus, Role, User
from apps.bookings.models import Booking, BookingItem, BookingStatus, SalesChannel
from apps.events.models import Event, EventStatus
from apps.finance.models import (
    FinancialTransaction,
    PayoutRequest,
    PayoutStatus,
    PlatformSettings,
    TransactionType,
)
from apps.finance.selectors import get_organizer_balance
from apps.staff.models import PointOfSaleAccount, ScannerAccount
from apps.tickets.models import TicketCheckIn

ZERO = Decimal("0.00")


def _sum(queryset: QuerySet, field: str, default: Any = ZERO) -> Any:
    return queryset.aggregate(total=Coalesce(Sum(field), default))["total"]


def _sales_by_channel(confirmed_bookings: QuerySet[Booking]) -> dict[str, dict[str, Any]]:
    """Bookings, tickets and amount per sales channel (two grouped queries)."""
    amounts = {
        row["channel"]: row
        for row in confirmed_bookings.order_by()
        .values("channel")
        .annotate(bookings=Count("id"), amount=Sum("total_amount"))
    }
    tickets = {
        row["booking__channel"]: row["tickets"]
        for row in BookingItem.objects.filter(booking__in=confirmed_bookings)
        .order_by()
        .values("booking__channel")
        .annotate(tickets=Sum("quantity"))
    }
    return {
        channel: {
            "bookings": amounts.get(channel, {}).get("bookings", 0),
            "tickets": tickets.get(channel, 0),
            "amount": amounts.get(channel, {}).get("amount") or ZERO,
        }
        for channel in SalesChannel.values
    }


TREND_WEEKS = 12
CHECK_IN_TREND_DAYS = 14


def _sales_trend(confirmed_bookings: QuerySet[Booking], weeks: int = TREND_WEEKS) -> list[dict[str, Any]]:
    """Sales per week (by confirmation time) for the last ``weeks`` weeks, oldest first.

    Every week is present, empty ones with zeros, so charts get an even axis.
    """
    today = timezone.localdate()
    first_week = today - timedelta(days=today.weekday(), weeks=weeks - 1)
    buckets: dict[date, dict[str, Any]] = {
        first_week + timedelta(weeks=i): {
            "week_start": first_week + timedelta(weeks=i),
            "online": ZERO,
            "pos": ZERO,
            "bookings": 0,
        }
        for i in range(weeks)
    }
    rows = (
        confirmed_bookings.filter(confirmed_at__date__gte=first_week)
        .annotate(week=TruncWeek("confirmed_at"))
        .order_by()
        .values("week", "channel")
        .annotate(amount=Sum("total_amount"), count=Count("id"))
    )
    for row in rows:
        bucket = buckets.get(timezone.localtime(row["week"]).date())
        if bucket is None:
            continue
        bucket["online" if row["channel"] == SalesChannel.ONLINE else "pos"] += row["amount"]
        bucket["bookings"] += row["count"]
    return list(buckets.values())


def _check_in_trend(check_ins: QuerySet[TicketCheckIn], days: int = CHECK_IN_TREND_DAYS) -> list[dict[str, Any]]:
    """Check-ins per day for the last ``days`` days, oldest first."""
    today = timezone.localdate()
    counts = {
        row["day"]: row["count"]
        for row in check_ins.filter(checked_in_at__date__gt=today - timedelta(days=days))
        .annotate(day=TruncDate("checked_in_at"))
        .order_by()
        .values("day")
        .annotate(count=Count("id"))
    }
    return [
        {"date": day, "check_ins": counts.get(day, 0)}
        for day in (today - timedelta(days=offset) for offset in range(days - 1, -1, -1))
    ]


def _payout_summary(payouts: QuerySet[PayoutRequest]) -> dict[str, dict[str, Any]]:
    rows = {
        row["status"]: row
        for row in payouts.order_by().values("status").annotate(count=Count("id"), amount=Sum("amount"))
    }
    return {
        status: {
            "count": rows.get(status, {}).get("count", 0),
            "amount": rows.get(status, {}).get("amount") or ZERO,
        }
        for status in PayoutStatus.values
    }


def _event_counts(events: QuerySet[Event]) -> dict[str, int]:
    return events.aggregate(
        total=Count("id"),
        draft=Count("id", filter=Q(status=EventStatus.DRAFT)),
        published=Count("id", filter=Q(status=EventStatus.PUBLISHED)),
        cancelled=Count("id", filter=Q(status=EventStatus.CANCELLED)),
    )


def organizer_dashboard(organizer: OrganizerProfile) -> dict[str, Any]:
    confirmed = Booking.objects.filter(event__organizer=organizer, status=BookingStatus.CONFIRMED)
    sales = _sales_by_channel(confirmed)
    balance = get_organizer_balance(organizer)
    return {
        "role": Role.ORGANIZER,
        "currency": PlatformSettings.load().currency,
        "organizer_status": organizer.status,
        "events": _event_counts(Event.objects.filter(organizer=organizer)),
        "tickets_sold": sum(channel["tickets"] for channel in sales.values()),
        "tickets_checked_in": TicketCheckIn.objects.filter(
            ticket__booking__event__organizer=organizer
        ).count(),
        "online_sales": sales[SalesChannel.ONLINE],
        "pos_sales": sales[SalesChannel.POINT_OF_SALE],
        "gross_revenue": balance.gross_revenue,
        "refunds": balance.refunds,
        "platform_fees": balance.platform_fees,
        "net_income": balance.net_income,
        "payouts": _payout_summary(PayoutRequest.objects.filter(organizer=organizer)),
        "available_balance": balance.available_balance,
        "balance": asdict(balance),
        "sales_trend": _sales_trend(confirmed),
    }


def admin_dashboard() -> dict[str, Any]:
    confirmed = Booking.objects.filter(status=BookingStatus.CONFIRMED)
    sales = _sales_by_channel(confirmed)
    ledger = FinancialTransaction.objects
    organizers = OrganizerProfile.objects.aggregate(
        total=Count("id"),
        approved=Count("id", filter=Q(status=OrganizerStatus.APPROVED)),
        pending=Count("id", filter=Q(status=OrganizerStatus.PENDING)),
        rejected=Count("id", filter=Q(status=OrganizerStatus.REJECTED)),
    )
    return {
        "role": Role.ADMIN,
        "currency": PlatformSettings.load().currency,
        "organizers": organizers,
        "attendees": User.objects.filter(role=Role.ATTENDEE).count(),
        "events": _event_counts(Event.objects.all()),
        "tickets_sold": sum(channel["tickets"] for channel in sales.values()),
        "online_sales": sales[SalesChannel.ONLINE],
        "pos_sales": sales[SalesChannel.POINT_OF_SALE],
        # Revenue and fees are net of refunds (a refund reverses both).
        "total_revenue": _sum(
            ledger.filter(type__in=[TransactionType.TICKET_SALE, TransactionType.REFUND]), "amount"
        ),
        "total_refunds": -_sum(ledger.filter(type=TransactionType.REFUND), "amount"),
        "total_platform_fees": -_sum(
            ledger.filter(type__in=[TransactionType.PLATFORM_FEE, TransactionType.FEE_REFUND]), "amount"
        ),
        "total_paid_out": -_sum(ledger.filter(type=TransactionType.PAYOUT), "amount"),
        "payouts": _payout_summary(PayoutRequest.objects.all()),
        "sales_trend": _sales_trend(confirmed),
    }


def attendee_dashboard(user: User) -> dict[str, Any]:
    bookings = Booking.objects.filter(customer=user)
    confirmed = bookings.filter(status=BookingStatus.CONFIRMED)
    return {
        "role": Role.ATTENDEE,
        "currency": PlatformSettings.load().currency,
        "bookings": {
            status: count
            for status, count in bookings.order_by()
            .values("status")
            .annotate(count=Count("id"))
            .values_list("status", "count")
        },
        "tickets": _sum(BookingItem.objects.filter(booking__in=confirmed), "quantity", 0),
        "upcoming_events": confirmed.filter(event__start_at__gte=timezone.now())
        .values("event")
        .distinct()
        .count(),
        "total_spent": _sum(confirmed, "total_amount"),
    }


def pos_dashboard(account: PointOfSaleAccount) -> dict[str, Any]:
    sales = Booking.objects.filter(point_of_sale=account, status=BookingStatus.CONFIRMED)
    today = sales.filter(created_at__date=timezone.localdate())
    return {
        "role": Role.POINT_OF_SALE,
        "currency": PlatformSettings.load().currency,
        "assigned_events": account.events.filter(status=EventStatus.PUBLISHED).count(),
        "sales_today": {
            "bookings": today.count(),
            "tickets": _sum(BookingItem.objects.filter(booking__in=today), "quantity", 0),
            "amount": _sum(today, "total_amount"),
        },
        "sales_total": {
            "bookings": sales.count(),
            "tickets": _sum(BookingItem.objects.filter(booking__in=sales), "quantity", 0),
            "amount": _sum(sales, "total_amount"),
        },
        "sales_trend": _sales_trend(sales),
    }


def scanner_dashboard(account: ScannerAccount) -> dict[str, Any]:
    mine = TicketCheckIn.objects.filter(scanner=account)
    return {
        "role": Role.SCANNER,
        "assigned_events": account.events.count(),
        "check_ins_today": mine.filter(checked_in_at__date=timezone.localdate()).count(),
        "check_ins_total": mine.count(),
        "check_in_trend": _check_in_trend(mine),
        "event_attendance": list(
            account.events.annotate(
                checked_in=Count("bookings__tickets__check_in", distinct=True),
            ).values("id", "title", "start_at", "checked_in")
        ),
    }


def event_statistics(event: Event) -> dict[str, Any]:
    """Sales and attendance per ticket type of one event."""
    confirmed_items = BookingItem.objects.filter(
        booking__event=event, booking__status=BookingStatus.CONFIRMED
    )
    revenue_by_type = {
        row["ticket_type"]: row
        for row in confirmed_items.order_by()
        .values("ticket_type")
        .annotate(
            revenue=Sum(
                F("unit_price") * F("quantity"), output_field=DecimalField(max_digits=14, decimal_places=2)
            ),
        )
    }
    checked_in_by_type = dict(
        TicketCheckIn.objects.filter(ticket__booking__event=event)
        .order_by()
        .values("ticket__booking_item__ticket_type")
        .annotate(n=Count("id"))
        .values_list("ticket__booking_item__ticket_type", "n")
    )
    ticket_types = [
        {
            "id": tt.pk,
            "name": tt.name,
            "price": tt.price,
            "quantity_total": tt.quantity_total,
            "quantity_sold": tt.quantity_sold,
            "quantity_reserved": tt.quantity_reserved,
            "quantity_available": tt.quantity_available,
            "revenue": revenue_by_type.get(tt.pk, {}).get("revenue") or ZERO,
            "checked_in": checked_in_by_type.get(tt.pk, 0),
        }
        for tt in event.ticket_types.order_by("price", "id")
    ]
    sales = _sales_by_channel(Booking.objects.filter(event=event, status=BookingStatus.CONFIRMED))
    return {
        "event": {"id": event.pk, "title": event.title, "status": event.status, "start_at": event.start_at},
        "tickets_sold": sum(tt["quantity_sold"] for tt in ticket_types),
        "tickets_checked_in": sum(tt["checked_in"] for tt in ticket_types),
        "online_sales": sales[SalesChannel.ONLINE],
        "pos_sales": sales[SalesChannel.POINT_OF_SALE],
        "gross_revenue": sum((tt["revenue"] for tt in ticket_types), ZERO),
        "ticket_types": ticket_types,
    }
