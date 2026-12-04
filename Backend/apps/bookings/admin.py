from django.contrib import admin

from .models import Booking, BookingItem, Payment


class BookingItemInline(admin.TabularInline):
    model = BookingItem
    extra = 0
    can_delete = False
    readonly_fields = ["ticket_type", "quantity", "unit_price"]


class PaymentInline(admin.TabularInline):
    model = Payment
    extra = 0
    can_delete = False
    readonly_fields = ["reference", "method", "status", "amount", "processed_at", "failure_reason"]


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    """Read-mostly: bookings change state only through the service layer."""

    list_display = ["reference", "event", "channel", "status", "total_amount", "created_at"]
    list_filter = ["channel", "status"]
    search_fields = ["reference", "customer_email", "customer_name"]
    readonly_fields = [f.name for f in Booking._meta.fields]
    inlines = [BookingItemInline, PaymentInline]

    def has_add_permission(self, request):
        return False


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ["reference", "booking", "method", "status", "amount", "processed_at"]
    list_filter = ["method", "status"]
    search_fields = ["reference", "booking__reference"]
    readonly_fields = [f.name for f in Payment._meta.fields]

    def has_add_permission(self, request):
        return False
