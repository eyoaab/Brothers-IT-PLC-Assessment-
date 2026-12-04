"""Page-number pagination shared by every list endpoint.

Response envelope::

    {"count": 57, "total_pages": 3, "page": 2, "page_size": 20,
     "next": "...?page=3", "previous": "...?page=1", "results": [...]}

``?page=`` selects the page and ``?page_size=`` (1-100) its size. A page past
the end returns ``404 invalid_page`` in the standard error envelope.
"""

from typing import Any

from django.core.paginator import InvalidPage
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from .exceptions import NotFoundError


class StandardPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100

    def paginate_queryset(self, queryset, request, view=None):
        page_size = self.get_page_size(request)
        if not page_size:
            return None
        paginator = self.django_paginator_class(queryset, page_size)
        page_number = self.get_page_number(request, paginator)
        if page_number in self.last_page_strings:
            page_number = paginator.num_pages
        try:
            self.page = paginator.page(page_number)
        except InvalidPage as exc:
            raise NotFoundError(
                "This page does not exist.",
                code="invalid_page",
                details={"page": page_number, "total_pages": paginator.num_pages},
            ) from exc
        self.request = request
        if paginator.num_pages > 1 and self.template is not None:
            self.display_page_controls = True
        return list(self.page)

    def get_paginated_response(self, data: list[Any]) -> Response:
        paginator = self.page.paginator
        return Response(
            {
                "count": paginator.count,
                "total_pages": paginator.num_pages,
                "page": self.page.number,
                "page_size": paginator.per_page,
                "next": self.get_next_link(),
                "previous": self.get_previous_link(),
                "results": data,
            }
        )

    def get_paginated_response_schema(self, schema: dict[str, Any]) -> dict[str, Any]:
        base = super().get_paginated_response_schema(schema)
        base["required"] = ["count", "total_pages", "page", "page_size", "next", "previous", "results"]
        base["properties"] = {
            "count": base["properties"]["count"],
            "total_pages": {"type": "integer", "example": 3},
            "page": {"type": "integer", "example": 2},
            "page_size": {"type": "integer", "example": 20},
            **{key: base["properties"][key] for key in ("next", "previous", "results")},
        }
        return base
