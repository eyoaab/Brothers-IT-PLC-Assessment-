"""Read-side queries for events. Scoping here is what isolates organizers."""

from django.db.models import Q

from apps.accounts.models import Role, User

from .models import Event, EventQuerySet, EventStatus


def events_visible_to(user: User) -> EventQuerySet:
    """Events a user may *view*: published ones, plus their own (organizer) or all (admin)."""
    events = Event.objects.select_related("organizer")
    if not user.is_authenticated:
        return events.published()
    if user.role == Role.ADMIN:
        return events
    if user.role == Role.ORGANIZER:
        return events.filter(Q(status=EventStatus.PUBLISHED) | Q(organizer__user=user))
    return events.published()


def events_managed_by(user: User) -> EventQuerySet:
    """Events a user may *manage*: an organizer's own events, every event for an admin."""
    events = Event.objects.select_related("organizer")
    if user.role == Role.ADMIN:
        return events
    if user.role == Role.ORGANIZER:
        return events.filter(organizer__user=user)
    return events.none()


def events_owned_by(user: User) -> EventQuerySet:
    """Events a user owns as organizer. Admins do not own events."""
    return Event.objects.select_related("organizer").filter(organizer__user=user)
