"""Monetary helpers.

All money is stored as ``Decimal`` with two decimal places and every
calculation goes through :func:`to_money` so floats never enter the system.
"""

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.db import models

MONEY_MAX_DIGITS = 12
MONEY_DECIMAL_PLACES = 2
CENT = Decimal("0.01")
ZERO = Decimal("0.00")


def to_money(value: Decimal | int | str) -> Decimal:
    """Convert ``value`` to a two-decimal ``Decimal`` using banker-safe rounding."""
    if isinstance(value, float):
        raise TypeError("Floats are not allowed for monetary values.")
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def money_field(**kwargs) -> models.DecimalField:
    """A ``DecimalField`` configured for monetary amounts."""
    kwargs.setdefault("max_digits", MONEY_MAX_DIGITS)
    kwargs.setdefault("decimal_places", MONEY_DECIMAL_PLACES)
    return models.DecimalField(**kwargs)


def money_to_str(data: Any) -> Any:
    """Recursively render ``Decimal`` values as fixed two-decimal strings.

    DRF's JSON encoder would turn bare ``Decimal`` objects into floats; use this
    on hand-built response payloads so money never passes through a float.
    """
    if isinstance(data, Decimal):
        return f"{to_money(data):.2f}"
    if isinstance(data, dict):
        return {key: money_to_str(value) for key, value in data.items()}
    if isinstance(data, list | tuple):
        return [money_to_str(value) for value in data]
    return data
