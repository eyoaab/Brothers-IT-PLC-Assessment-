from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role
from apps.accounts.permissions import IsScanner, roles
from apps.core.views import UserScopedQuerysetMixin
from apps.staff.selectors import get_scanner_account

from . import qr, selectors, services
from .documents import tickets_pdf_response
from .filters import CheckInFilter, TicketFilter
from .models import Ticket, TicketCheckIn
from .serializers import (
    CheckInSerializer,
    TicketDetailSerializer,
    TicketSerializer,
    TicketValidationRequestSerializer,
    TicketValidationResultSerializer,
)


@extend_schema(tags=["tickets"])
class TicketViewSet(UserScopedQuerysetMixin, viewsets.ReadOnlyModelViewSet):
    """Electronic tickets. Attendees see only their own; organizers those of their events."""

    queryset = Ticket.objects.none()

    filterset_class = TicketFilter
    search_fields = ["ticket_number", "booking__reference"]
    ordering_fields = ["created_at"]

    def get_user_queryset(self):
        return selectors.tickets_visible_to(self.request.user)

    def get_serializer_class(self):
        return TicketDetailSerializer if self.action == "retrieve" else TicketSerializer

    @extend_schema(responses={(200, "image/png"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"], url_path="qr", url_name="qr")
    def qr_code(self, request, pk=None):
        """Download the ticket's QR code as a PNG image."""
        ticket = self.get_object()
        response = HttpResponse(qr.render_png(ticket.qr_token), content_type="image/png")
        response["Content-Disposition"] = f'attachment; filename="{ticket.ticket_number}.png"'
        response["Cache-Control"] = "private, no-store"
        return response

    @extend_schema(responses={(200, "application/pdf"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        """Download the printable e-ticket (PDF with event details and QR code)."""
        ticket = self.get_object()
        return tickets_pdf_response([ticket], filename=ticket.ticket_number)


@extend_schema(tags=["scanner"])
class TicketValidationView(APIView):
    """Validate a scanned or typed ticket code and check the attendee in."""

    permission_classes = [IsScanner]

    @extend_schema(
        request=TicketValidationRequestSerializer,
        responses={
            200: TicketValidationResultSerializer,
            403: OpenApiResponse(description="Ticket belongs to an event not assigned to this scanner."),
            404: OpenApiResponse(description="No ticket matches the code."),
            409: OpenApiResponse(description="Ticket already used, cancelled, or event cancelled."),
        },
    )
    def post(self, request):
        serializer = TicketValidationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        check_in = services.check_in_ticket(
            scanner=get_scanner_account(request.user), code=serializer.validated_data["code"]
        )
        ticket = selectors.ticket_with_details(check_in.ticket_id)
        return Response(
            {
                "result": "valid",
                "message": "Ticket is valid. Attendee checked in.",
                "checked_in_at": check_in.checked_in_at,
                "ticket": TicketSerializer(ticket, context={"request": request}).data,
            }
        )


@extend_schema(tags=["scanner"])
class CheckInListView(UserScopedQuerysetMixin, generics.ListAPIView):
    """Attendance records for the events the caller is responsible for."""

    queryset = TicketCheckIn.objects.none()

    serializer_class = CheckInSerializer
    permission_classes = [roles(Role.SCANNER, Role.ORGANIZER, Role.ADMIN)]
    filterset_class = CheckInFilter
    search_fields = ["ticket__ticket_number", "ticket__booking__customer_name"]
    ordering_fields = ["checked_in_at"]

    def get_user_queryset(self):
        return selectors.check_ins_visible_to(self.request.user)
