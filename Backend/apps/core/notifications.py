"""Transactional email delivery.

Messages are handed to the mail backend only after the surrounding database
transaction commits: a rolled-back sale never sends a confirmation, and a
mail-server failure is logged instead of undoing a completed operation.
"""

import logging
from collections.abc import Iterable

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction

logger = logging.getLogger(__name__)


def send_notification(*, to: str | Iterable[str], subject: str, body: str) -> None:
    recipients = [address for address in ([to] if isinstance(to, str) else to) if address]
    if not recipients:
        return

    def deliver() -> None:
        try:
            send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, recipients)
        except Exception:  # noqa: BLE001 - delivery problems must not break the request
            logger.exception("Could not send notification %r to %s", subject, recipients)

    transaction.on_commit(deliver)
