"""Local time for printed documents (tickets, emails)."""

from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.utils import timezone


def event_local(value: datetime) -> datetime:
    """``value`` in the events' time zone (``EVENT_TIME_ZONE``), e.g. EAT for Addis Ababa."""
    return timezone.localtime(value, ZoneInfo(settings.EVENT_TIME_ZONE))
