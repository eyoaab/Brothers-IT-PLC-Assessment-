from django.db.models import Prefetch, QuerySet
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.accounts.permissions import IsAdmin, IsApprovedOrganizer
from apps.core.views import UserScopedQuerysetMixin

# Cancelling an event settles its bookings, so this view orchestrates the bookings app.
from apps.bookings.services import cancel_event_and_refund

from . import selectors, services
from .filters import EventFilter
from .models import Event, TicketType
from .serializers import (
    EventCancellationResultSerializer,
    EventCancelSerializer,
    EventDetailSerializer,
    EventSerializer,
    TicketTypeManageSerializer,
    TicketTypePublicSerializer,
)


@extend_schema(tags=["events"])
class EventViewSet(
    UserScopedQuerysetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Browse published events (public) and manage your own (approved organizers).

    Search by title with ``?search=``; filter with ``category``, ``date_from``,
    ``date_to``, ``status`` and ``mine=true``.
    """

    queryset = Event.objects.none()

    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filterset_class = EventFilter
    search_fields = ["title"]
    ordering_fields = ["start_at", "created_at", "title"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        if self.action == "cancel":
            return [(IsAdmin | IsApprovedOrganizer)()]
        return [IsApprovedOrganizer()]

    def get_user_queryset(self) -> QuerySet[Event]:
        user = self.request.user
        if self.action == "list":
            return selectors.events_visible_to(user).with_ticket_summary().order_by("start_at", "id")
        if self.action == "retrieve":
            queryset = selectors.events_visible_to(user)
        elif self.action == "cancel":
            queryset = selectors.events_managed_by(user)
        else:
            queryset = selectors.events_owned_by(user)
        return queryset.prefetch_related(
            Prefetch("ticket_types", queryset=TicketType.objects.order_by("price"))
        )

    def get_serializer_class(self):
        return EventSerializer if self.action == "list" else EventDetailSerializer

    def perform_create(self, serializer):
        serializer.instance = services.create_event(
            organizer=self.request.user.organizer_profile, **serializer.validated_data
        )

    def perform_update(self, serializer):
        serializer.instance = services.update_event(serializer.instance, **serializer.validated_data)

    @extend_schema(request=None, responses=EventDetailSerializer)
    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        event = services.publish_event(self.get_object())
        return Response(EventDetailSerializer(event, context=self.get_serializer_context()).data)

    @extend_schema(request=EventCancelSerializer, responses=EventCancellationResultSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Cancel the event: pending bookings are cancelled and paid ones refunded."""
        serializer = EventCancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event, refunded = cancel_event_and_refund(
            event_id=self.get_object().pk, reason=serializer.validated_data["reason"]
        )
        event.refunded_bookings = refunded
        return Response(EventCancellationResultSerializer(event, context=self.get_serializer_context()).data)


@extend_schema(tags=["events"])
class TicketTypeViewSet(UserScopedQuerysetMixin, viewsets.ModelViewSet):
    """Ticket types of one event. Anyone who can see the event can list them;
    only the owning organizer can create, change or delete them."""

    queryset = TicketType.objects.none()

    pagination_class = None
    filter_backends: list = []
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsApprovedOrganizer()]

    def get_event(self) -> Event:
        if not hasattr(self, "_event"):
            user = self.request.user
            source = (
                selectors.events_visible_to(user)
                if self.action in {"list", "retrieve"}
                else selectors.events_owned_by(user)
            )
            self._event = get_object_or_404(source, pk=self.kwargs["event_pk"])
        return self._event

    def _user_manages_event(self) -> bool:
        user = self.request.user
        return (
            user.is_authenticated
            and selectors.events_managed_by(user).filter(pk=self.get_event().pk).exists()
        )

    def get_user_queryset(self) -> QuerySet[TicketType]:
        return self.get_event().ticket_types.order_by("price", "id")

    def get_serializer_class(self):
        if getattr(self, "swagger_fake_view", False):
            return TicketTypeManageSerializer
        if self.action in {"list", "retrieve"} and not self._user_manages_event():
            return TicketTypePublicSerializer
        return TicketTypeManageSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if not getattr(self, "swagger_fake_view", False):
            context["event"] = self.get_event()
        return context

    def perform_create(self, serializer):
        serializer.instance = services.create_ticket_type(event=self.get_event(), **serializer.validated_data)

    def perform_update(self, serializer):
        serializer.instance = services.update_ticket_type(serializer.instance, **serializer.validated_data)

    def destroy(self, request, *args, **kwargs):
        services.delete_ticket_type(self.get_object())
        return Response(status=status.HTTP_204_NO_CONTENT)
