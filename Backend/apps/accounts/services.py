from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.core.exceptions import ConflictError

from .models import OrganizerProfile, OrganizerStatus, Role, User


def register_attendee(*, email: str, password: str, **profile) -> User:
    return User.objects.create_user(email=email, password=password, role=Role.ATTENDEE, **profile)


@transaction.atomic
def register_organizer(
    *,
    email: str,
    password: str,
    organization_name: str,
    description: str = "",
    contact_phone: str = "",
    website: str = "",
    **user_fields,
) -> User:
    """Create an organizer account. It stays pending until an admin approves it."""
    user = User.objects.create_user(email=email, password=password, role=Role.ORGANIZER, **user_fields)
    OrganizerProfile.objects.create(
        user=user,
        organization_name=organization_name,
        description=description,
        contact_phone=contact_phone,
        website=website,
    )
    return user


def _review_organizer(
    profile: OrganizerProfile, *, reviewer: User, new_status: str, notes: str
) -> OrganizerProfile:
    with transaction.atomic():
        profile = OrganizerProfile.objects.select_for_update().get(pk=profile.pk)
        if profile.status == new_status:
            raise ConflictError(
                f"Organizer is already {profile.get_status_display().lower()}.",
                code="organizer_already_reviewed",
            )
        profile.status = new_status
        profile.reviewed_by = reviewer
        profile.reviewed_at = timezone.now()
        profile.review_notes = notes
        profile.save(update_fields=["status", "reviewed_by", "reviewed_at", "review_notes", "updated_at"])
    return profile


def approve_organizer(profile: OrganizerProfile, *, reviewer: User, notes: str = "") -> OrganizerProfile:
    return _review_organizer(profile, reviewer=reviewer, new_status=OrganizerStatus.APPROVED, notes=notes)


def reject_organizer(profile: OrganizerProfile, *, reviewer: User, notes: str = "") -> OrganizerProfile:
    return _review_organizer(profile, reviewer=reviewer, new_status=OrganizerStatus.REJECTED, notes=notes)


def revoke_sessions(user: User) -> int:
    """Blacklist every refresh token of ``user`` so all their sessions must log in again.

    Access tokens are short-lived (``JWT_ACCESS_MINUTES``); inactive users are
    additionally rejected on every request.
    """
    revoked = 0
    for token in OutstandingToken.objects.filter(user=user).exclude(blacklistedtoken__isnull=False):
        BlacklistedToken.objects.get_or_create(token=token)
        revoked += 1
    return revoked


@transaction.atomic
def change_password(user: User, *, new_password: str) -> None:
    """Set a new password and sign the user out everywhere."""
    validate_password(new_password, user)
    user.set_password(new_password)
    user.save(update_fields=["password"])
    revoke_sessions(user)


@transaction.atomic
def set_user_active(user: User, *, is_active: bool) -> User:
    user.is_active = is_active
    user.save(update_fields=["is_active"])
    if not is_active:
        revoke_sessions(user)
    return user
