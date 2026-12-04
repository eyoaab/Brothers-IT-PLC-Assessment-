from django.contrib import admin

from .models import Ticket, TicketCheckIn


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ["ticket_number", "booking", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["ticket_number", "booking__reference"]
    readonly_fields = ["ticket_number", "qr_token", "booking", "booking_item"]


@admin.register(TicketCheckIn)
class TicketCheckInAdmin(admin.ModelAdmin):
    list_display = ["ticket", "scanner", "checked_in_at"]
    readonly_fields = ["ticket", "scanner", "checked_in_at"]
