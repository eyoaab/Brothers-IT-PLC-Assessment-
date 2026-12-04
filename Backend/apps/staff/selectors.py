from apps.accounts.models import User
from apps.core.exceptions import ForbiddenError
from apps.events.models import EventQuerySet

from .models import PointOfSaleAccount, ScannerAccount


def get_pos_account(user: User) -> PointOfSaleAccount:
    account = getattr(user, "pos_account", None)
    if account is None:
        raise ForbiddenError("This user is not a point-of-sale account.", code="not_pos_account")
    return account


def get_scanner_account(user: User) -> ScannerAccount:
    account = getattr(user, "scanner_account", None)
    if account is None:
        raise ForbiddenError("This user is not a scanner account.", code="not_scanner_account")
    return account


def assigned_events(account: PointOfSaleAccount | ScannerAccount) -> EventQuerySet:
    return account.events.select_related("organizer").all()
