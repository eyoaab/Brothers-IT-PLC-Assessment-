from dataclasses import asdict

from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdmin, IsApprovedOrganizer
from apps.core.views import UserScopedQuerysetMixin

from . import selectors, services
from .filters import FinancialTransactionFilter, PayoutRequestFilter
from .models import FinancialTransaction, PayoutAccount, PayoutRequest, PlatformSettings
from .serializers import (
    BalanceSerializer,
    FinancialTransactionSerializer,
    OrganizerBalanceRowSerializer,
    PayoutAccountSerializer,
    PayoutRequestCreateSerializer,
    PayoutRequestSerializer,
    PayoutReviewSerializer,
    PlatformSettingsSerializer,
)


def _balance_payload(balance: selectors.OrganizerBalance) -> dict:
    return {"currency": PlatformSettings.load().currency, **asdict(balance)}


# --- Organizer ------------------------------------------------------------------


@extend_schema(tags=["organizer"])
class OrganizerBalanceView(APIView):
    """The organizer's balance, computed from the ledger."""

    permission_classes = [IsApprovedOrganizer]

    @extend_schema(responses=BalanceSerializer)
    def get(self, request):
        balance = selectors.get_organizer_balance(request.user.organizer_profile)
        return Response(BalanceSerializer(_balance_payload(balance)).data)


@extend_schema(tags=["organizer"])
class OrganizerTransactionListView(UserScopedQuerysetMixin, generics.ListAPIView):
    """The organizer's ledger: sales, platform fees and payouts."""

    queryset = FinancialTransaction.objects.none()

    permission_classes = [IsApprovedOrganizer]
    serializer_class = FinancialTransactionSerializer
    filterset_class = FinancialTransactionFilter
    ordering_fields = ["created_at", "amount"]

    def get_user_queryset(self):
        return selectors.transactions_visible_to(self.request.user)


@extend_schema(tags=["organizer"])
class PayoutAccountViewSet(
    UserScopedQuerysetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Registered payout destinations. Deactivate instead of deleting: payouts reference them."""

    queryset = PayoutAccount.objects.none()

    permission_classes = [IsApprovedOrganizer]
    serializer_class = PayoutAccountSerializer
    pagination_class = None
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_user_queryset(self):
        return PayoutAccount.objects.filter(organizer__user=self.request.user)

    def perform_create(self, serializer):
        account = PayoutAccount(organizer=self.request.user.organizer_profile, **serializer.validated_data)
        serializer.instance = services.save_payout_account(account)

    def perform_update(self, serializer):
        account = serializer.instance
        for field, value in serializer.validated_data.items():
            setattr(account, field, value)
        serializer.instance = services.save_payout_account(account)


@extend_schema(tags=["organizer"])
class OrganizerPayoutViewSet(UserScopedQuerysetMixin, mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    """Submit payout requests and review their history."""

    queryset = PayoutRequest.objects.none()

    permission_classes = [IsApprovedOrganizer]
    serializer_class = PayoutRequestSerializer
    filterset_class = PayoutRequestFilter
    ordering_fields = ["created_at", "amount"]

    def get_user_queryset(self):
        return selectors.payout_requests_visible_to(self.request.user)

    @extend_schema(request=PayoutRequestCreateSerializer, responses={201: PayoutRequestSerializer})
    def create(self, request, *args, **kwargs):
        serializer = PayoutRequestCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        payout = services.request_payout(
            organizer=request.user.organizer_profile,
            payout_account=serializer.validated_data["payout_account"],
            amount=serializer.validated_data["amount"],
        )
        return Response(PayoutRequestSerializer(payout).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=PayoutRequestSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Withdraw a pending request. The reserved amount becomes available again."""
        payout = services.cancel_payout(payout_id=int(pk), organizer=request.user.organizer_profile)
        return Response(PayoutRequestSerializer(payout).data)


# --- Administrator --------------------------------------------------------------


@extend_schema(tags=["admin"])
class AdminPayoutViewSet(UserScopedQuerysetMixin, viewsets.ReadOnlyModelViewSet):
    """All organizers' payout requests, with approval and rejection."""

    queryset = PayoutRequest.objects.none()

    permission_classes = [IsAdmin]
    serializer_class = PayoutRequestSerializer
    filterset_class = PayoutRequestFilter
    search_fields = ["organizer__organization_name"]
    ordering_fields = ["created_at", "amount"]

    def get_user_queryset(self):
        return selectors.payout_requests_visible_to(self.request.user)

    @extend_schema(request=PayoutReviewSerializer, responses=PayoutRequestSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        notes = self._notes(request)
        payout = services.approve_payout(payout_id=int(pk), reviewer=request.user, notes=notes)
        return Response(PayoutRequestSerializer(payout).data)

    @extend_schema(request=PayoutReviewSerializer, responses=PayoutRequestSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        notes = self._notes(request)
        payout = services.reject_payout(payout_id=int(pk), reviewer=request.user, notes=notes)
        return Response(PayoutRequestSerializer(payout).data)

    @staticmethod
    def _notes(request) -> str:
        serializer = PayoutReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data["notes"]


@extend_schema(tags=["admin"])
class AdminTransactionListView(UserScopedQuerysetMixin, generics.ListAPIView):
    """The financial activity of every organizer."""

    queryset = FinancialTransaction.objects.none()

    permission_classes = [IsAdmin]
    serializer_class = FinancialTransactionSerializer
    filterset_class = FinancialTransactionFilter
    search_fields = ["organizer__organization_name", "booking__reference"]
    ordering_fields = ["created_at", "amount"]

    def get_user_queryset(self):
        return selectors.transactions_visible_to(self.request.user)


@extend_schema(tags=["admin"])
class AdminOrganizerBalanceListView(generics.ListAPIView):
    """Balance of every organizer."""

    permission_classes = [IsAdmin]
    serializer_class = OrganizerBalanceRowSerializer
    filter_backends: list = []

    def get_queryset(self):
        return selectors.organizers_with_balances().order_by("organization_name")

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        currency = PlatformSettings.load().currency
        rows = [
            {
                "organizer_id": organizer.pk,
                "organization_name": organizer.organization_name,
                "currency": currency,
                **asdict(selectors.OrganizerBalance.from_annotated(organizer)),
            }
            for organizer in page
        ]
        return self.get_paginated_response(OrganizerBalanceRowSerializer(rows, many=True).data)


@extend_schema(tags=["admin"])
class PlatformSettingsView(APIView):
    """Platform fee configuration."""

    permission_classes = [IsAdmin]

    @extend_schema(responses=PlatformSettingsSerializer)
    def get(self, request):
        return Response(PlatformSettingsSerializer(PlatformSettings.load()).data)

    @extend_schema(request=PlatformSettingsSerializer, responses=PlatformSettingsSerializer)
    def patch(self, request):
        serializer = PlatformSettingsSerializer(PlatformSettings.load(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        platform = services.update_platform_settings(updated_by=request.user, **serializer.validated_data)
        return Response(PlatformSettingsSerializer(platform).data)
