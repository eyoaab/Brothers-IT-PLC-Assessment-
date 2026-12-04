from django.contrib import admin

from .models import FinancialTransaction, PayoutAccount, PayoutRequest, PlatformSettings


@admin.register(PlatformSettings)
class PlatformSettingsAdmin(admin.ModelAdmin):
    list_display = ["platform_fee_percent", "platform_fee_fixed", "minimum_payout_amount", "currency"]


@admin.register(FinancialTransaction)
class FinancialTransactionAdmin(admin.ModelAdmin):
    """The ledger is append-only and written by services; the admin can only read it."""

    list_display = ["created_at", "organizer", "type", "amount", "booking", "payout_request"]
    list_filter = ["type"]
    search_fields = ["organizer__organization_name", "booking__reference"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PayoutAccount)
class PayoutAccountAdmin(admin.ModelAdmin):
    list_display = ["organizer", "method", "provider_name", "account_name", "is_default", "is_active"]


@admin.register(PayoutRequest)
class PayoutRequestAdmin(admin.ModelAdmin):
    list_display = ["id", "organizer", "amount", "status", "created_at", "reviewed_at"]
    list_filter = ["status"]
    readonly_fields = [f.name for f in PayoutRequest._meta.fields]

    def has_add_permission(self, request):
        return False
