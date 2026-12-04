from django.conf import settings
from django.db import models

from apps.accounts.models import OrganizerProfile
from apps.core.models import TimeStampedModel
from apps.events.models import Event


class PointOfSaleAccount(TimeStampedModel):
    """A sales desk login created by an organizer. Sells only for assigned events."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="pos_account"
    )
    organizer = models.ForeignKey(OrganizerProfile, on_delete=models.PROTECT, related_name="pos_accounts")
    display_name = models.CharField(max_length=120)
    location = models.CharField(max_length=200, blank=True)
    events = models.ManyToManyField(Event, blank=True, related_name="pos_accounts")

    class Meta:
        ordering = ["display_name", "id"]
        verbose_name = "point-of-sale account"

    def __str__(self) -> str:
        return self.display_name


class ScannerAccount(TimeStampedModel):
    """An entrance scanner login created by an organizer. Validates only assigned events."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="scanner_account"
    )
    organizer = models.ForeignKey(OrganizerProfile, on_delete=models.PROTECT, related_name="scanner_accounts")
    display_name = models.CharField(max_length=120)
    events = models.ManyToManyField(Event, blank=True, related_name="scanner_accounts")

    class Meta:
        ordering = ["display_name", "id"]

    def __str__(self) -> str:
        return self.display_name
