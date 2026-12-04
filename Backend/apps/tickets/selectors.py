from django.db.models import QuerySet

from apps.accounts.models import Role, User

from .models import Ticket, TicketCheckIn


def _tickets_with_details() -> QuerySet[Ticket]:
    return Ticket.objects.select_related("booking__event", "booking_item__ticket_type", "check_in")


def ticket_with_details(ticket_id: int) -> Ticket:
    return _tickets_with_details().get(pk=ticket_id)


def tickets_visible_to(user: User) -> QuerySet[Ticket]:
    tickets = _tickets_with_details()
    match user.role:
        case Role.ADMIN:
            return tickets
        case Role.ATTENDEE:
            return tickets.filter(booking__customer=user)
        case Role.ORGANIZER:
            return tickets.filter(booking__event__organizer__user=user)
        case Role.POINT_OF_SALE:
            return tickets.filter(booking__point_of_sale__user=user)
        case _:
            return tickets.none()


def check_ins_visible_to(user: User) -> QuerySet[TicketCheckIn]:
    """Attendance records: scanners see their assigned events, organizers their own events."""
    check_ins = TicketCheckIn.objects.select_related(
        "scanner", "ticket__booking__event", "ticket__booking_item__ticket_type"
    )
    match user.role:
        case Role.ADMIN:
            return check_ins
        case Role.ORGANIZER:
            return check_ins.filter(ticket__booking__event__organizer__user=user)
        case Role.SCANNER:
            return check_ins.filter(ticket__booking__event__scanner_accounts__user=user)
        case _:
            return check_ins.none()
