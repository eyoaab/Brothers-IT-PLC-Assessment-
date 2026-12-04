"""Test data builders and helpers shared by every app's test suite."""

import threading
from collections.abc import Callable, Iterable
from datetime import timedelta
from decimal import Decimal
from itertools import count
from typing import Any

from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import OrganizerProfile, OrganizerStatus, Role, User
from apps.bookings import services as booking_services
from apps.bookings.models import Booking
from apps.events.models import Event, EventCategory, EventStatus, TicketType
from apps.finance.models import PayoutAccount
from apps.staff.models import PointOfSaleAccount, ScannerAccount

PASSWORD = "Str0ng-Test-Pass!"
_sequence = count(1)


def _next() -> int:
    return next(_sequence)


def make_user(role: str = Role.ATTENDEE, *, email: str | None = None, **extra: Any) -> User:
    email = email or f"{role}{_next()}@example.test"
    if role == Role.ADMIN:
        return User.objects.create_superuser(email=email, password=PASSWORD, **extra)
    return User.objects.create_user(email=email, password=PASSWORD, role=role, **extra)


def make_organizer(*, approved: bool = True, name: str | None = None) -> OrganizerProfile:
    user = make_user(Role.ORGANIZER)
    return OrganizerProfile.objects.create(
        user=user,
        organization_name=name or f"Organizer {user.pk}",
        status=OrganizerStatus.APPROVED if approved else OrganizerStatus.PENDING,
    )


def make_event(
    organizer: OrganizerProfile,
    *,
    status: str = EventStatus.PUBLISHED,
    starts_in: timedelta = timedelta(days=10),
    title: str | None = None,
    category: str = EventCategory.CONCERT,
) -> Event:
    start = timezone.now() + starts_in
    return Event.objects.create(
        organizer=organizer,
        title=title or f"Event {_next()}",
        description="A test event",
        category=category,
        venue="Millennium Hall, Addis Ababa",
        start_at=start,
        end_at=start + timedelta(hours=4),
        status=status,
    )


def make_ticket_type(
    event: Event,
    *,
    price: str = "100.00",
    quantity: int = 100,
    max_per_purchase: int = 10,
    name: str | None = None,
    sale_start: timedelta = timedelta(days=-1),
) -> TicketType:
    return TicketType.objects.create(
        event=event,
        name=name or f"Ticket {_next()}",
        price=Decimal(price),
        quantity_total=quantity,
        sale_start_at=timezone.now() + sale_start,
        sale_end_at=event.start_at,
        max_per_purchase=max_per_purchase,
    )


def make_pos_account(organizer: OrganizerProfile, events: Iterable[Event] = ()) -> PointOfSaleAccount:
    account = PointOfSaleAccount.objects.create(
        user=make_user(Role.POINT_OF_SALE), organizer=organizer, display_name=f"Desk {_next()}"
    )
    account.events.set(events)
    return account


def make_scanner_account(organizer: OrganizerProfile, events: Iterable[Event] = ()) -> ScannerAccount:
    account = ScannerAccount.objects.create(
        user=make_user(Role.SCANNER), organizer=organizer, display_name=f"Gate {_next()}"
    )
    account.events.set(events)
    return account


def make_payout_account(organizer: OrganizerProfile) -> PayoutAccount:
    return PayoutAccount.objects.create(
        organizer=organizer,
        provider_name="Commercial Bank of Ethiopia",
        account_name=organizer.organization_name,
        account_number=f"1000{_next():08d}",
        is_default=not organizer.payout_accounts.exists(),
    )


def line(ticket_type: TicketType, quantity: int = 1) -> booking_services.OrderLine:
    return booking_services.OrderLine(ticket_type.pk, quantity)


def buy_online(customer: User, ticket_type: TicketType, quantity: int = 1) -> Booking:
    """Run the full online flow (book, pay, confirm) through the service layer."""
    booking = booking_services.create_online_booking(
        customer=customer, event_id=ticket_type.event_id, lines=[line(ticket_type, quantity)]
    )
    payment, _ = booking_services.initiate_online_payment(booking_id=booking.pk, customer=customer)
    booking_services.simulate_payment_result(payment_id=payment.pk, customer=customer, succeed=True)
    booking.refresh_from_db()
    return booking


def sell_at_pos(account: PointOfSaleAccount, ticket_type: TicketType, quantity: int = 1) -> Booking:
    return booking_services.create_pos_sale(
        pos_account=account,
        event_id=ticket_type.event_id,
        lines=[line(ticket_type, quantity)],
        customer=booking_services.WalkInCustomer(name="Walk-in"),
    )


def run_concurrently(func: Callable[[int], Any], workers: int) -> list[Any]:
    """Run ``func(i)`` in ``workers`` threads released at the same instant.

    Each thread uses its own database connection, so this exercises real
    PostgreSQL row locking. Returns each call's result or raised exception.
    """
    barrier = threading.Barrier(workers)
    results: list[Any] = [None] * workers

    def target(index: int) -> None:
        try:
            barrier.wait()
            results[index] = func(index)
        except Exception as exc:  # noqa: BLE001 - collected for the assertion
            results[index] = exc
        finally:
            connection.close()

    threads = [threading.Thread(target=target, args=(i,)) for i in range(workers)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return results


class ApiTestCase(APITestCase):
    def client_for(self, user: User | None) -> APIClient:
        client = APIClient()
        if user is not None:
            client.force_authenticate(user)
        return client

    def assertError(self, response, status_code: int, code: str | None = None) -> None:  # noqa: N802
        self.assertEqual(response.status_code, status_code, response.content)
        if code is not None:
            self.assertEqual(response.json()["error"]["code"], code, response.content)
