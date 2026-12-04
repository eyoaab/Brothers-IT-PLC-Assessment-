from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

organizer_router = SimpleRouter()
organizer_router.register(
    "pos-accounts", views.OrganizerPointOfSaleAccountViewSet, basename="organizer-pos-account"
)
organizer_router.register(
    "scanner-accounts", views.OrganizerScannerAccountViewSet, basename="organizer-scanner-account"
)

urlpatterns = [
    path("organizer/", include(organizer_router.urls)),
    path("pos/events/", views.PointOfSaleEventListView.as_view(), name="pos-events"),
    path("scanner/events/", views.ScannerEventListView.as_view(), name="scanner-events"),
]
