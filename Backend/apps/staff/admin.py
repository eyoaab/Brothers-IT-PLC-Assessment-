from django.contrib import admin

from .models import PointOfSaleAccount, ScannerAccount


@admin.register(PointOfSaleAccount)
class PointOfSaleAccountAdmin(admin.ModelAdmin):
    list_display = ["display_name", "user", "organizer", "location"]
    search_fields = ["display_name", "user__email"]
    filter_horizontal = ["events"]


@admin.register(ScannerAccount)
class ScannerAccountAdmin(admin.ModelAdmin):
    list_display = ["display_name", "user", "organizer"]
    search_fields = ["display_name", "user__email"]
    filter_horizontal = ["events"]
