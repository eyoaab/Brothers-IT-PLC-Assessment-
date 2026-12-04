"""Domain exceptions and the API-wide error envelope.

Every error response has the same shape::

    {"error": {"code": "<machine_code>", "message": "<human text>", "details": {...}}}
"""

import logging
from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


class DomainError(exceptions.APIException):
    """A business rule was violated. Raised by service-layer functions."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "business_rule_violation"
    default_detail = "The request violates a business rule."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(detail=message or self.default_detail, code=code or self.default_code)
        self.error_code = code or self.default_code
        self.details = details or {}


class ConflictError(DomainError):
    """The resource is in a state that does not allow the operation."""

    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"
    default_detail = "The resource is in a conflicting state."


class ForbiddenError(DomainError):
    status_code = status.HTTP_403_FORBIDDEN
    default_code = "permission_denied"
    default_detail = "You do not have permission to perform this action."


class NotFoundError(DomainError):
    status_code = status.HTTP_404_NOT_FOUND
    default_code = "not_found"
    default_detail = "The requested resource was not found."


def _first_code(codes: Any, fallback: str) -> str:
    if isinstance(codes, str):
        return codes
    if isinstance(codes, list) and codes:
        return _first_code(codes[0], fallback)
    if isinstance(codes, dict) and codes:
        return _first_code(next(iter(codes.values())), fallback)
    return fallback


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(
            exc.message_dict if hasattr(exc, "error_dict") else {"non_field_errors": exc.messages}
        )
    elif isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        return _unhandled_error_response(exc, context)

    if isinstance(exc, DomainError):
        body = {"code": exc.error_code, "message": str(exc.detail), "details": exc.details}
    elif isinstance(exc, exceptions.ValidationError):
        body = {
            "code": "validation_error",
            "message": "The submitted data is invalid.",
            "details": response.data
            if isinstance(response.data, dict)
            else {"non_field_errors": response.data},
        }
    else:
        detail = response.data.get("detail", "") if isinstance(response.data, dict) else response.data
        body = {
            "code": _first_code(exc.get_codes(), "error")
            if isinstance(exc, exceptions.APIException)
            else "error",
            "message": str(detail),
            "details": {},
        }

    response.data = {"error": body}
    return response


def error_body(code: str, message: str, details: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"error": {"code": code, "message": message, "details": details or {}}}


def _unhandled_error_response(exc: Exception, context: dict[str, Any]) -> Response:
    """Keep the error envelope even for errors no layer anticipated.

    A database integrity error means a constraint caught a conflicting write
    (e.g. a race lost to another request), so it is reported as 409. Anything
    else is logged with its traceback and hidden behind a generic 500.
    """
    view = context.get("view").__class__.__name__ if context.get("view") else "unknown view"
    if isinstance(exc, IntegrityError):
        logger.warning("Integrity error in %s: %s", view, exc)
        return Response(
            error_body("conflict", "The request conflicts with existing data."),
            status=status.HTTP_409_CONFLICT,
        )
    logger.exception("Unhandled error in %s", view, exc_info=exc)
    return Response(
        error_body("server_error", "An unexpected error occurred."),
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
