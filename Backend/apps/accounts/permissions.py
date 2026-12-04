"""Role-based permission classes.

Permissions answer "may this kind of user call this endpoint at all?".
Record-level isolation ("is this *their* booking?") is enforced by scoping
querysets in each app's selectors, so foreign records return 404.
"""

from rest_framework.permissions import BasePermission

from .models import OrganizerStatus, Role


class HasRole(BasePermission):
    allowed_roles: tuple[str, ...] = ()
    message = "Your account role is not allowed to perform this action."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.role in self.allowed_roles)


def roles(*allowed: str) -> type[HasRole]:
    """Build a permission class that admits any of the given roles."""
    return type(f"HasRole_{'_'.join(allowed)}", (HasRole,), {"allowed_roles": allowed})


class IsAdmin(HasRole):
    allowed_roles = (Role.ADMIN,)


class IsOrganizer(HasRole):
    allowed_roles = (Role.ORGANIZER,)


class IsAttendee(HasRole):
    allowed_roles = (Role.ATTENDEE,)


class IsPointOfSale(HasRole):
    allowed_roles = (Role.POINT_OF_SALE,)


class IsScanner(HasRole):
    allowed_roles = (Role.SCANNER,)


class IsApprovedOrganizer(IsOrganizer):
    message = "Your organizer account must be approved by an administrator first."

    def has_permission(self, request, view) -> bool:
        if not super().has_permission(request, view):
            return False
        profile = getattr(request.user, "organizer_profile", None)
        return profile is not None and profile.status == OrganizerStatus.APPROVED
