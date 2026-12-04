from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("bookings", views.BookingViewSet, basename="booking")
router.register("payments", views.PaymentViewSet, basename="payment")
router.register("pos/sales", views.PosSaleViewSet, basename="pos-sale")

urlpatterns = [path("", include(router.urls))]
