import django_filters

from .models import Ticket, TicketCheckIn


class TicketFilter(django_filters.FilterSet):
    event = django_filters.NumberFilter(field_name="booking__event")
    booking = django_filters.NumberFilter(field_name="booking")

    class Meta:
        model = Ticket
        fields = ["status", "event", "booking"]


class CheckInFilter(django_filters.FilterSet):
    event = django_filters.NumberFilter(field_name="ticket__booking__event")

    class Meta:
        model = TicketCheckIn
        fields = ["event", "scanner"]
