"""Record-level access rules for bookings and payments.

Anything outside a user's scope is simply absent from their queryset, so
requests for someone else's booking or payment return 404.
"""

from django.db.models import QuerySet

from apps.accounts.models import Role, User

from .models import Booking, Payment


def bookings_visible_to(user: User) -> QuerySet[Booking]:
    bookings = Booking.objects.select_related("event", "point_of_sale").prefetch_related(
        "items__ticket_type", "payments"
    )
    match user.role:
        case Role.ADMIN:
            return bookings
        case Role.ATTENDEE:
            return bookings.filter(customer=user)
        case Role.ORGANIZER:
            return bookings.filter(event__organizer__user=user)
        case Role.POINT_OF_SALE:
            return bookings.filter(point_of_sale__user=user)
        case _:
            return bookings.none()


def payments_visible_to(user: User) -> QuerySet[Payment]:
    payments = Payment.objects.select_related("booking")
    match user.role:
        case Role.ADMIN:
            return payments
        case Role.ATTENDEE:
            return payments.filter(booking__customer=user)
        case Role.ORGANIZER:
            return payments.filter(booking__event__organizer__user=user)
        case Role.POINT_OF_SALE:
            return payments.filter(booking__point_of_sale__user=user)
        case _:
            return payments.none()
