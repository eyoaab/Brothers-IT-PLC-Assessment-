from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("tickets", views.TicketViewSet, basename="ticket")

urlpatterns = [
    path("tickets/validate/", views.TicketValidationView.as_view(), name="ticket-validate"),
    path("check-ins/", views.CheckInListView.as_view(), name="check-in-list"),
    path("", include(router.urls)),
]
