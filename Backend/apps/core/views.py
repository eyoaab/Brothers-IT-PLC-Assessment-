from django.db import connection
from django.http import JsonResponse

from .exceptions import error_body


def health_check(request):
    """Liveness/readiness probe used by Docker. Verifies the database is reachable."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception:
        return JsonResponse({"status": "unavailable"}, status=503)
    return JsonResponse({"status": "ok"})


def api_not_found(request, *args, **kwargs):
    """JSON 404 for any unknown path under ``/api/`` (instead of Django's HTML page)."""
    return JsonResponse(
        error_body("not_found", "Unknown API endpoint. Note that every API path ends with a slash."),
        status=404,
    )


def server_error(request, *args, **kwargs):
    """Production ``handler500``: never leak an HTML error page to API clients."""
    return JsonResponse(error_body("server_error", "An unexpected error occurred."), status=500)


class UserScopedQuerysetMixin:
    """For API views whose records depend on who is asking.

    Subclasses implement :meth:`get_user_queryset`, which applies the
    record-level access rules for ``request.user``. The class-level
    ``queryset = Model.objects.none()`` only tells tooling (routers, the
    OpenAPI generator) which model the view serves; it is what the schema
    generator receives, because there is no real user while it runs.
    """

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset
        return self.get_user_queryset()

    def get_user_queryset(self):
        raise NotImplementedError
