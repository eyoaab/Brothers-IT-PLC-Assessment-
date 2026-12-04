import django_filters

from .models import Event, EventCategory, EventStatus


class EventFilter(django_filters.FilterSet):
    category = django_filters.ChoiceFilter(choices=EventCategory.choices)
    status = django_filters.ChoiceFilter(choices=EventStatus.choices)
    date_from = django_filters.DateFilter(field_name="start_at", lookup_expr="date__gte")
    date_to = django_filters.DateFilter(field_name="start_at", lookup_expr="date__lte")
    mine = django_filters.BooleanFilter(method="filter_mine", label="Only my events (organizers)")

    class Meta:
        model = Event
        fields = ["category", "status", "organizer", "date_from", "date_to", "mine"]

    def filter_mine(self, queryset, name, value):
        user = self.request.user if self.request else None
        if value and user and user.is_authenticated:
            return queryset.filter(organizer__user=user)
        return queryset
