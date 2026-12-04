from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

admin_router = DefaultRouter()
admin_router.register("organizers", views.AdminOrganizerViewSet, basename="admin-organizer")
admin_router.register("users", views.AdminUserViewSet, basename="admin-user")

urlpatterns = [
    path("auth/register/", views.RegisterAttendeeView.as_view(), name="auth-register"),
    path("auth/register/organizer/", views.RegisterOrganizerView.as_view(), name="auth-register-organizer"),
    path("auth/login/", views.LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", views.MeView.as_view(), name="auth-me"),
    path("auth/change-password/", views.ChangePasswordView.as_view(), name="auth-change-password"),
    path("organizer/profile/", views.OrganizerProfileView.as_view(), name="organizer-profile"),
    path("admin/", include(admin_router.urls)),
]
