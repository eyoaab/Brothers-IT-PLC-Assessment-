from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

organizer_router = SimpleRouter()
organizer_router.register("payout-accounts", views.PayoutAccountViewSet, basename="organizer-payout-account")
organizer_router.register("payouts", views.OrganizerPayoutViewSet, basename="organizer-payout")

admin_router = SimpleRouter()
admin_router.register("payouts", views.AdminPayoutViewSet, basename="admin-payout")

urlpatterns = [
    path("organizer/balance/", views.OrganizerBalanceView.as_view(), name="organizer-balance"),
    path(
        "organizer/transactions/", views.OrganizerTransactionListView.as_view(), name="organizer-transactions"
    ),
    path("organizer/", include(organizer_router.urls)),
    path("admin/transactions/", views.AdminTransactionListView.as_view(), name="admin-transactions"),
    path(
        "admin/organizer-balances/",
        views.AdminOrganizerBalanceListView.as_view(),
        name="admin-organizer-balances",
    ),
    path("admin/settings/", views.PlatformSettingsView.as_view(), name="admin-platform-settings"),
    path("admin/", include(admin_router.urls)),
]
