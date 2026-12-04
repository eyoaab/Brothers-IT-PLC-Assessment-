from django.contrib import admin

from .models import Event, TicketType


class TicketTypeInline(admin.TabularInline):
    model = TicketType
    extra = 0
    readonly_fields = ["quantity_sold", "quantity_reserved"]


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ["title", "organizer", "category", "status", "start_at"]
    list_filter = ["status", "category"]
    search_fields = ["title", "venue", "organizer__organization_name"]
    inlines = [TicketTypeInline]
