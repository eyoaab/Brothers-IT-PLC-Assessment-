from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.models import Role
from apps.accounts.permissions import IsAdmin, IsApprovedOrganizer, IsAttendee, IsPointOfSale, roles
from apps.core.exceptions import ConflictError
from apps.core.views import UserScopedQuerysetMixin
from apps.staff.selectors import get_pos_account
from apps.tickets.documents import tickets_pdf_response
from apps.tickets.selectors import tickets_visible_to

from . import selectors, services
from .filters import BookingFilter, PaymentFilter
from .models import Booking, BookingStatus, Payment, SalesChannel
from .serializers import (
    BookingDetailSerializer,
    BookingSerializer,
    OrderSerializer,
    PaymentSerializer,
    PosSaleSerializer,
    ReasonSerializer,
    SimulatePaymentSerializer,
)

_BOOKING_READERS = roles(Role.ADMIN, Role.ORGANIZER, Role.ATTENDEE, Role.POINT_OF_SALE)


@extend_schema(tags=["bookings"])
class BookingViewSet(UserScopedQuerysetMixin, mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    """Online bookings and booking history.

    Attendees create and pay their own bookings; organizers see bookings of
    their events; admins see everything.
    """

    queryset = Booking.objects.none()

    filterset_class = BookingFilter
    search_fields = ["reference", "customer_name", "customer_email"]
    ordering_fields = ["created_at", "total_amount"]

    def get_permissions(self):
        if self.action in {"create", "payments", "cancel"}:
            return [IsAttendee()]
        if self.action == "refund":
            return [(IsAdmin | IsApprovedOrganizer)()]
        return [_BOOKING_READERS()]

    def get_user_queryset(self):
        queryset = selectors.bookings_visible_to(self.request.user)
        if self.action == "retrieve":
            queryset = queryset.prefetch_related(
                "tickets__booking__event", "tickets__booking_item__ticket_type"
            )
        return queryset

    def get_serializer_class(self):
        return BookingSerializer if self.action == "list" else BookingDetailSerializer

    @extend_schema(request=OrderSerializer, responses={201: BookingDetailSerializer})
    def create(self, request, *args, **kwargs):
        serializer = OrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = services.create_online_booking(
            customer=request.user,
            event_id=serializer.validated_data["event"],
            lines=serializer.order_lines(),
        )
        return Response(self._detail(booking), status=status.HTTP_201_CREATED)

    @extend_schema(
        request=None,
        responses={
            201: PaymentSerializer,
            200: OpenApiResponse(PaymentSerializer, description="An open payment already existed."),
        },
    )
    @action(detail=True, methods=["post"])
    def payments(self, request, pk=None):
        """Initiate a simulated online payment for this booking."""
        payment, created = services.initiate_online_payment(booking_id=int(pk), customer=request.user)
        return Response(
            PaymentSerializer(payment).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )

    @extend_schema(request=None, responses=BookingDetailSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Abandon an unpaid booking and release its tickets."""
        booking = services.cancel_pending_booking(booking_id=int(pk), customer=request.user)
        return Response(self._detail(booking))

    @extend_schema(request=ReasonSerializer, responses=BookingDetailSerializer)
    @action(detail=True, methods=["post"])
    def refund(self, request, pk=None):
        """Refund a paid booking (simulated). Event organizer or administrator only."""
        serializer = ReasonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = services.refund_booking(
            booking_id=self.get_object().pk, reason=serializer.validated_data["reason"]
        )
        return Response(self._detail(booking))

    @extend_schema(responses={(200, "application/pdf"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"], url_path="tickets/download", url_name="download-tickets")
    def download_tickets(self, request, pk=None):
        """Download all e-tickets of a confirmed booking as one PDF (one page per ticket)."""
        booking = self.get_object()
        if booking.status != BookingStatus.CONFIRMED:
            raise ConflictError(
                "Tickets are available once the booking is paid.", code="booking_not_confirmed"
            )
        tickets = tickets_visible_to(request.user).filter(booking=booking)
        return tickets_pdf_response(tickets, filename=f"tickets-{booking.reference}")

    def _detail(self, booking):
        booking = (
            selectors.bookings_visible_to(self.request.user).prefetch_related("tickets").get(pk=booking.pk)
        )
        return BookingDetailSerializer(booking, context=self.get_serializer_context()).data


@extend_schema(tags=["bookings"])
class PaymentViewSet(UserScopedQuerysetMixin, viewsets.ReadOnlyModelViewSet):
    """Payment history. ``simulate`` plays the role of the payment gateway."""

    queryset = Payment.objects.none()

    serializer_class = PaymentSerializer
    filterset_class = PaymentFilter
    ordering_fields = ["created_at"]

    def get_permissions(self):
        if self.action == "simulate":
            return [IsAttendee()]
        return [_BOOKING_READERS()]

    def get_user_queryset(self):
        return selectors.payments_visible_to(self.request.user)

    @extend_schema(request=SimulatePaymentSerializer, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def simulate(self, request, pk=None):
        """Complete (``success``) or fail (``failure``) a pending simulated payment."""
        serializer = SimulatePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = services.simulate_payment_result(
            payment_id=int(pk),
            customer=request.user,
            succeed=serializer.validated_data["outcome"] == "success",
        )
        return Response(PaymentSerializer(payment).data)


@extend_schema(tags=["pos"])
class PosSaleViewSet(UserScopedQuerysetMixin, mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    """Point-of-sale cash sales. A POS account sees only its own sales;
    organizers see POS sales of their events; admins see all."""

    queryset = Booking.objects.none()

    filterset_class = BookingFilter
    search_fields = ["reference", "customer_name", "customer_email"]
    ordering_fields = ["created_at", "total_amount"]

    def get_permissions(self):
        if self.action == "create":
            return [IsPointOfSale()]
        return [roles(Role.ADMIN, Role.ORGANIZER, Role.POINT_OF_SALE)()]

    def get_user_queryset(self):
        return selectors.bookings_visible_to(self.request.user).filter(channel=SalesChannel.POINT_OF_SALE)

    def get_serializer_class(self):
        return BookingSerializer if self.action == "list" else BookingDetailSerializer

    @extend_schema(request=PosSaleSerializer, responses={201: BookingDetailSerializer})
    def create(self, request, *args, **kwargs):
        serializer = PosSaleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = services.create_pos_sale(
            pos_account=get_pos_account(request.user),
            event_id=serializer.validated_data["event"],
            lines=serializer.order_lines(),
            customer=serializer.walk_in_customer(),
        )
        booking = self.get_queryset().prefetch_related("tickets").get(pk=booking.pk)
        return Response(
            BookingDetailSerializer(booking, context=self.get_serializer_context()).data,
            status=status.HTTP_201_CREATED,
        )
