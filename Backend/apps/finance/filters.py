import django_filters

from .models import FinancialTransaction, PayoutRequest


class FinancialTransactionFilter(django_filters.FilterSet):
    created_from = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_to = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")
    channel = django_filters.CharFilter(field_name="booking__channel")

    class Meta:
        model = FinancialTransaction
        fields = ["type", "organizer", "booking", "channel", "created_from", "created_to"]


class PayoutRequestFilter(django_filters.FilterSet):
    class Meta:
        model = PayoutRequest
        fields = ["status", "organizer"]
