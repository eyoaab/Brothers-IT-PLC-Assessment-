from django.db.models import Prefetch, QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, viewsets

from apps.accounts.permissions import IsApprovedOrganizer, IsPointOfSale, IsScanner
from apps.core.views import UserScopedQuerysetMixin
from apps.events.models import Event, EventStatus, TicketType

from . import selectors, services
from .models import PointOfSaleAccount, ScannerAccount
from .serializers import (
    AssignedEventSerializer,
    AssignedEventWithTicketTypesSerializer,
    PointOfSaleAccountSerializer,
    ScannerAccountSerializer,
)


class _OrganizerStaffViewSet(
    UserScopedQuerysetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Organizer CRUD for staff accounts. Deactivate with ``PATCH {"is_active": false}``;
    accounts are never deleted because sales and check-ins reference them."""

    model: type[PointOfSaleAccount] | type[ScannerAccount]
    permission_classes = [IsApprovedOrganizer]
    search_fields = ["display_name", "user__email"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_user_queryset(self) -> QuerySet:
        return (
            self.model.objects.filter(organizer__user=self.request.user)
            .select_related("user")
            .prefetch_related("events")
        )

    def perform_create(self, serializer):
        serializer.instance = services.create_staff_account(
            self.model, organizer=self.request.user.organizer_profile, **serializer.to_service_kwargs()
        )

    def perform_update(self, serializer):
        serializer.instance = services.update_staff_account(
            serializer.instance, **serializer.to_service_kwargs()
        )


@extend_schema(tags=["organizer"])
class OrganizerPointOfSaleAccountViewSet(_OrganizerStaffViewSet):
    model = PointOfSaleAccount
    queryset = PointOfSaleAccount.objects.none()
    serializer_class = PointOfSaleAccountSerializer


@extend_schema(tags=["organizer"])
class OrganizerScannerAccountViewSet(_OrganizerStaffViewSet):
    model = ScannerAccount
    queryset = ScannerAccount.objects.none()
    serializer_class = ScannerAccountSerializer


@extend_schema(tags=["pos"])
class PointOfSaleEventListView(UserScopedQuerysetMixin, generics.ListAPIView):
    """Published events assigned to the signed-in point-of-sale account, with ticket types."""

    queryset = Event.objects.none()

    permission_classes = [IsPointOfSale]
    serializer_class = AssignedEventWithTicketTypesSerializer
    search_fields = ["title"]

    def get_user_queryset(self):
        account = selectors.get_pos_account(self.request.user)
        return (
            selectors.assigned_events(account)
            .filter(status=EventStatus.PUBLISHED)
            .prefetch_related(Prefetch("ticket_types", queryset=TicketType.objects.order_by("price")))
        )


@extend_schema(tags=["scanner"])
class ScannerEventListView(UserScopedQuerysetMixin, generics.ListAPIView):
    """Events assigned to the signed-in scanner account."""

    queryset = Event.objects.none()

    permission_classes = [IsScanner]
    serializer_class = AssignedEventSerializer
    search_fields = ["title"]

    def get_user_queryset(self):
        return selectors.assigned_events(selectors.get_scanner_account(self.request.user))
