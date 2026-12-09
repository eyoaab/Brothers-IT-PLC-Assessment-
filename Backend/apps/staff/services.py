"""Creation and management of point-of-sale and scanner accounts."""

from collections.abc import Iterable

from django.db import transaction

from apps.accounts.models import OrganizerProfile, Role, User
from apps.accounts.services import revoke_sessions
from apps.events.models import Event

from .models import PointOfSaleAccount, ScannerAccount

StaffAccount = PointOfSaleAccount | ScannerAccount

_ROLE_FOR_MODEL: dict[type[StaffAccount], str] = {
    PointOfSaleAccount: Role.POINT_OF_SALE,
    ScannerAccount: Role.SCANNER,
}


@transaction.atomic
def create_staff_account(
    model: type[StaffAccount],
    *,
    organizer: OrganizerProfile,
    email: str,
    password: str,
    display_name: str,
    events: Iterable[Event] = (),
    is_active: bool = True,
    **extra,
) -> StaffAccount:
    user = User.objects.create_user(
        email=email, password=password, role=_ROLE_FOR_MODEL[model], is_active=is_active
    )
    account = model.objects.create(user=user, organizer=organizer, display_name=display_name, **extra)
    account.events.set(events)
    return account


@transaction.atomic
def update_staff_account(
    account: StaffAccount,
    *,
    events: Iterable[Event] | None = None,
    is_active: bool | None = None,
    password: str | None = None,
    **fields,
) -> StaffAccount:
    for name, value in fields.items():
        setattr(account, name, value)
    account.save()
    if events is not None:
        account.events.set(events)
    user_changes: list[str] = []
    if is_active is not None:
        account.user.is_active = is_active
        user_changes.append("is_active")
    if password:
        account.user.set_password(password)
        user_changes.append("password")
    if user_changes:
        account.user.save(update_fields=user_changes)
        if password or is_active is False:
            revoke_sessions(account.user)  # a reset or disabled login must not keep working
    return account
