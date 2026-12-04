from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role
from apps.accounts.permissions import IsAdmin, IsApprovedOrganizer, roles
from apps.bookings.filters import BookingFilter
from apps.bookings.models import Booking
from apps.finance.filters import FinancialTransactionFilter
from apps.finance.models import FinancialTransaction
from apps.finance.selectors import transactions_visible_to
from apps.core.exceptions import ForbiddenError
from apps.core.money import money_to_str
from apps.events.selectors import events_managed_by
from apps.staff.selectors import get_pos_account, get_scanner_account

from . import reports, selectors


@extend_schema(tags=["dashboard"])
class DashboardView(APIView):
    """Role-specific dashboard. The response shape depends on the caller's ``role``."""

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        user = request.user
        match user.role:
            case Role.ADMIN:
                data = selectors.admin_dashboard()
            case Role.ORGANIZER:
                profile = getattr(user, "organizer_profile", None)
                if profile is None:
                    raise ForbiddenError(
                        "This account has no organizer profile.", code="no_organizer_profile"
                    )
                data = selectors.organizer_dashboard(profile)
            case Role.ATTENDEE:
                data = selectors.attendee_dashboard(user)
            case Role.POINT_OF_SALE:
                data = selectors.pos_dashboard(get_pos_account(user))
            case Role.SCANNER:
                data = selectors.scanner_dashboard(get_scanner_account(user))
            case _:
                raise ForbiddenError()
        return Response(money_to_str(data))


@extend_schema(tags=["events"])
class EventStatisticsView(APIView):
    """Ticket sales and attendance statistics of one event (owner organizer or admin)."""

    permission_classes = [roles(Role.ORGANIZER, Role.ADMIN)]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, pk: int):
        event = get_object_or_404(events_managed_by(request.user), pk=pk)
        return Response(money_to_str(selectors.event_statistics(event)))


class _CsvReportView(generics.GenericAPIView):
    """Base for CSV exports: field filters only, no pagination (the response is streamed)."""

    permission_classes = [IsAdmin | IsApprovedOrganizer]
    filter_backends = [DjangoFilterBackend]
    pagination_class = None


@extend_schema(tags=["reports"], responses={(200, "text/csv"): OpenApiTypes.BINARY})
class SalesReportView(_CsvReportView):
    """CSV of paid and refunded bookings with fees and net amounts from the ledger.

    Filters: ``event``, ``channel``, ``status``, ``point_of_sale``, ``created_from``, ``created_to``.
    Organizers get their own events only.
    """

    queryset = Booking.objects.none()
    filterset_class = BookingFilter

    def get(self, request):
        bookings = self.filter_queryset(reports.sales_for(request.user))
        return reports.csv_response(reports.SALES_HEADER, reports.sales_rows(bookings), "sales-report")


@extend_schema(tags=["reports"], responses={(200, "text/csv"): OpenApiTypes.BINARY})
class TransactionReportView(_CsvReportView):
    """CSV of ledger entries (sales, fees, refunds, payouts). Organizers get their own ledger only.

    Filters: ``type``, ``organizer``, ``channel``, ``created_from``, ``created_to``.
    """

    queryset = FinancialTransaction.objects.none()
    filterset_class = FinancialTransactionFilter

    def get(self, request):
        entries = self.filter_queryset(transactions_visible_to(request.user))
        return reports.csv_response(reports.TRANSACTIONS_HEADER, reports.transaction_rows(entries), "ledger")
