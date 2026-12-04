from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("events", views.EventViewSet, basename="event")

ticket_type_list = views.TicketTypeViewSet.as_view({"get": "list", "post": "create"})
ticket_type_detail = views.TicketTypeViewSet.as_view(
    {"get": "retrieve", "patch": "partial_update", "delete": "destroy"}
)

urlpatterns = [
    path("events/<int:event_pk>/ticket-types/", ticket_type_list, name="event-ticket-type-list"),
    path("events/<int:event_pk>/ticket-types/<int:pk>/", ticket_type_detail, name="event-ticket-type-detail"),
    path("", include(router.urls)),
]
