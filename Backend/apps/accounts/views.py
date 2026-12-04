from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.core.exceptions import DomainError

from . import services
from .models import OrganizerProfile, User
from .permissions import IsAdmin, IsOrganizer
from .serializers import (
    AdminOrganizerSerializer,
    AdminUserUpdateSerializer,
    AttendeeRegistrationSerializer,
    ChangePasswordSerializer,
    LoginResponseSerializer,
    LoginSerializer,
    LogoutSerializer,
    OrganizerProfileSerializer,
    OrganizerRegistrationSerializer,
    ProfileUpdateSerializer,
    ReviewNotesSerializer,
    TokenPairSerializer,
    UserSerializer,
)


class _AuthThrottleMixin:
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class RegisterAttendeeView(_AuthThrottleMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(request=AttendeeRegistrationSerializer, responses={201: UserSerializer}, tags=["auth"])
    def post(self, request):
        serializer = AttendeeRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.register_attendee(**serializer.validated_data)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class RegisterOrganizerView(_AuthThrottleMixin, APIView):
    """Organizer sign-up. The account must be approved by an admin before selling."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(request=OrganizerRegistrationSerializer, responses={201: UserSerializer}, tags=["auth"])
    def post(self, request):
        serializer = OrganizerRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.register_organizer(**serializer.validated_data)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(_AuthThrottleMixin, TokenObtainPairView):
    serializer_class = LoginSerializer

    @extend_schema(responses={200: LoginResponseSerializer}, tags=["auth"])
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


class RefreshView(TokenRefreshView):
    @extend_schema(tags=["auth"])
    def post(self, request, *args, **kwargs):
        return super().post(request, *args, **kwargs)


class LogoutView(APIView):
    """Revoke a refresh token so it can no longer mint access tokens."""

    @extend_schema(request=LogoutSerializer, responses={204: None}, tags=["auth"])
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            if str(token.get("user_id")) != str(request.user.pk):
                raise DomainError("Token does not belong to the current user.", code="invalid_token")
            token.blacklist()
        except TokenError as exc:
            raise DomainError(str(exc), code="invalid_token") from exc
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    @extend_schema(responses=UserSerializer, tags=["auth"])
    def get(self, request):
        return Response(UserSerializer(request.user).data)

    @extend_schema(request=ProfileUpdateSerializer, responses=UserSerializer, tags=["auth"])
    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    """Change the password. Every existing session is revoked; a fresh token pair is returned."""

    @extend_schema(request=ChangePasswordSerializer, responses={200: TokenPairSerializer}, tags=["auth"])
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        services.change_password(request.user, new_password=serializer.validated_data["new_password"])
        refresh = RefreshToken.for_user(request.user)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)})


@extend_schema(tags=["organizer"])
class OrganizerProfileView(generics.RetrieveUpdateAPIView):
    """The signed-in organizer's own business profile (editable even while pending)."""

    serializer_class = OrganizerProfileSerializer
    permission_classes = [IsOrganizer]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self) -> OrganizerProfile:
        return self.request.user.organizer_profile


@extend_schema(tags=["admin"])
class AdminOrganizerViewSet(viewsets.ReadOnlyModelViewSet):
    """Review organizer registration requests."""

    serializer_class = AdminOrganizerSerializer
    permission_classes = [IsAdmin]
    filterset_fields = ["status"]
    search_fields = ["organization_name", "user__email"]
    ordering_fields = ["created_at", "organization_name"]

    def get_queryset(self) -> QuerySet[OrganizerProfile]:
        return OrganizerProfile.objects.select_related("user")

    @extend_schema(request=ReviewNotesSerializer, responses=AdminOrganizerSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._review(request, services.approve_organizer)

    @extend_schema(request=ReviewNotesSerializer, responses=AdminOrganizerSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._review(request, services.reject_organizer)

    def _review(self, request, review):
        serializer = ReviewNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile = review(self.get_object(), reviewer=request.user, notes=serializer.validated_data["notes"])
        return Response(self.get_serializer(profile).data)


@extend_schema(tags=["admin"])
class AdminUserViewSet(mixins.UpdateModelMixin, viewsets.ReadOnlyModelViewSet):
    """Manage platform accounts. Only activation can be changed here."""

    permission_classes = [IsAdmin]
    filterset_fields = ["role", "is_active"]
    search_fields = ["email", "first_name", "last_name"]
    ordering_fields = ["date_joined", "email"]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self) -> QuerySet[User]:
        return User.objects.select_related("organizer_profile")

    def get_serializer_class(self):
        return AdminUserUpdateSerializer if self.action == "partial_update" else UserSerializer

    @extend_schema(request=AdminUserUpdateSerializer, responses=UserSerializer)
    def partial_update(self, request, *args, **kwargs):
        user = self.get_object()
        if user == request.user:
            raise DomainError("You cannot change your own activation status.", code="cannot_modify_self")
        serializer = AdminUserUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.set_user_active(user, is_active=serializer.validated_data["is_active"])
        return Response(UserSerializer(user).data)
