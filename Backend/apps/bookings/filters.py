import django_filters

from .models import Booking, Payment


class BookingFilter(django_filters.FilterSet):
    created_from = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_to = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = Booking
        fields = ["status", "channel", "event", "point_of_sale", "created_from", "created_to"]


class PaymentFilter(django_filters.FilterSet):
    class Meta:
        model = Payment
        fields = ["status", "method", "booking"]
