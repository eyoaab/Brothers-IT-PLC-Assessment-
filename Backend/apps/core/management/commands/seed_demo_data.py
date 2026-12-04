"""Load demo data: one account per role, events, ticket types, sales, check-ins and payouts.

Everything is created through the service layer, so the demo data obeys the
same business rules (inventory, ledger, fees) as real usage.
"""

from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts import services as account_services
from apps.accounts.models import OrganizerProfile, Role, User
from apps.bookings import services as booking_services
from apps.events import services as event_services
from apps.events.models import Event, EventCategory, TicketType
from apps.finance import services as finance_services
from apps.finance.models import PayoutAccount, PlatformSettings
from apps.staff import services as staff_services
from apps.staff.models import PointOfSaleAccount, ScannerAccount
from apps.tickets.services import check_in_ticket

DEMO_PASSWORD = "Demo@12345"
ADMIN_EMAIL = "admin@demo.test"


class Command(BaseCommand):
    help = "Create demo users for every role plus sample events, bookings, tickets and payouts."

    def handle(self, *args, **options):
        if User.objects.filter(email=ADMIN_EMAIL).exists():
            self.stdout.write(self.style.WARNING("Demo data already loaded; nothing to do."))
            self._print_credentials()
            return

        with transaction.atomic():
            self._seed()
        self.stdout.write(self.style.SUCCESS("Demo data loaded."))
        self._print_credentials()

    # ------------------------------------------------------------------
    def _seed(self) -> None:
        now = timezone.now()
        PlatformSettings.load()  # 5% fee, ETB, minimum payout 100.00

        admin = User.objects.create_superuser(
            email=ADMIN_EMAIL, password=DEMO_PASSWORD, first_name="Platform", last_name="Admin"
        )
        addis_live = self._organizer("organizer@demo.test", "Addis Live Events", admin)
        tech_hub = self._organizer("organizer2@demo.test", "Habesha Tech Hub", admin)
        account_services.register_organizer(
            email="pending.organizer@demo.test",
            password=DEMO_PASSWORD,
            organization_name="Awaiting Approval PLC",
        )
        attendee = account_services.register_attendee(
            email="attendee@demo.test", password=DEMO_PASSWORD, first_name="Hanna", last_name="Tesfaye"
        )
        attendee2 = account_services.register_attendee(
            email="attendee2@demo.test", password=DEMO_PASSWORD, first_name="Dawit", last_name="Bekele"
        )

        jazz = self._event(
            addis_live,
            "Ethio-Jazz Night",
            EventCategory.CONCERT,
            "Fendika Cultural Center, Addis Ababa",
            now + timedelta(days=14),
            hours=4,
            ticket_types=[
                ("Early Bird", "350.00", 50, now + timedelta(days=3)),
                ("Regular", "500.00", 200, None),
                ("VIP", "1500.00", 40, None),
            ],
        )
        summit = self._event(
            addis_live,
            "Addis Tech Summit 2027",
            EventCategory.CONFERENCE,
            "Skylight Hotel, Addis Ababa",
            now + timedelta(days=30),
            hours=9,
            ticket_types=[("Standard", "1200.00", 300, None), ("Student", "400.00", 100, None)],
        )
        self._event(
            addis_live,
            "Great Ethiopian Fun Run",
            EventCategory.SPORTS,
            "Meskel Square, Addis Ababa",
            now + timedelta(days=45),
            hours=5,
            ticket_types=[("Runner", "250.00", 500, None)],
        )
        self._event(
            addis_live,
            "Street Photography Workshop",
            EventCategory.WORKSHOP,
            "Alliance Ethio-Française, Addis Ababa",
            now + timedelta(days=60),
            hours=6,
            ticket_types=[("Participant", "800.00", 25, None)],
            publish=False,
        )
        comedy = self._event(
            addis_live,
            "Comedy Night (cancelled)",
            EventCategory.OTHER,
            "Ghion Hotel, Addis Ababa",
            now + timedelta(days=20),
            hours=3,
            ticket_types=[("General", "300.00", 100, None)],
        )
        self._event(
            tech_hub,
            "Startup Pitch Workshop",
            EventCategory.WORKSHOP,
            "iceaddis, Addis Ababa",
            now + timedelta(days=21),
            hours=5,
            ticket_types=[("Founder", "600.00", 60, None)],
        )

        desk = staff_services.create_staff_account(
            PointOfSaleAccount,
            organizer=addis_live,
            email="pos@demo.test",
            password=DEMO_PASSWORD,
            display_name="Fendika Box Office",
            location="Fendika main entrance",
            events=[jazz, summit],
        )
        scanner = staff_services.create_staff_account(
            ScannerAccount,
            organizer=addis_live,
            email="scanner@demo.test",
            password=DEMO_PASSWORD,
            display_name="Gate A Scanner",
            events=[jazz, summit],
        )

        regular, vip = self._types(jazz, "Regular", "VIP")
        (student,) = self._types(summit, "Student")
        line = booking_services.OrderLine

        # Confirmed online booking with a check-in.
        confirmed = self._buy_online(attendee, jazz, [line(regular.pk, 2), line(vip.pk, 1)])
        check_in_ticket(scanner=scanner, code=confirmed.tickets.first().qr_token)
        self._buy_online(attendee2, summit, [line(student.pk, 1)])
        # A booking awaiting payment, and one whose payment failed.
        booking_services.create_online_booking(
            customer=attendee2, event_id=jazz.pk, lines=[line(regular.pk, 1)]
        )
        failed = booking_services.create_online_booking(
            customer=attendee, event_id=summit.pk, lines=[line(student.pk, 2)]
        )
        payment, _ = booking_services.initiate_online_payment(booking_id=failed.pk, customer=attendee)
        booking_services.simulate_payment_result(payment_id=payment.pk, customer=attendee, succeed=False)
        # Cash sales at the box office.
        booking_services.create_pos_sale(
            pos_account=desk,
            event_id=jazz.pk,
            lines=[line(regular.pk, 3)],
            customer=booking_services.WalkInCustomer(name="Selam Getachew", phone="+251911000000"),
        )
        # A sold-then-cancelled event: cancelling refunds its paid bookings automatically.
        (general,) = self._types(comedy, "General")
        self._buy_online(attendee2, comedy, [line(general.pk, 2)])
        booking_services.cancel_event_and_refund(event_id=comedy.pk, reason="Performer unavailable.")

        # Payouts: one approved, one pending.
        payout_account = finance_services.save_payout_account(
            PayoutAccount(
                organizer=addis_live,
                provider_name="Commercial Bank of Ethiopia",
                account_name="Addis Live Events PLC",
                account_number="1000123456789",
                is_default=True,
            )
        )
        approved = finance_services.request_payout(
            organizer=addis_live, payout_account=payout_account, amount=Decimal("1000.00")
        )
        finance_services.approve_payout(
            payout_id=approved.pk, reviewer=admin, notes="Transferred (simulated)."
        )
        finance_services.request_payout(
            organizer=addis_live, payout_account=payout_account, amount=Decimal("500.00")
        )

    # ------------------------------------------------------------------
    def _organizer(self, email: str, name: str, admin: User) -> OrganizerProfile:
        user = account_services.register_organizer(
            email=email, password=DEMO_PASSWORD, organization_name=name
        )
        return account_services.approve_organizer(
            user.organizer_profile, reviewer=admin, notes="Demo account"
        )

    def _event(self, organizer, title, category, venue, start, *, hours, ticket_types, publish=True) -> Event:
        event = event_services.create_event(
            organizer=organizer,
            title=title,
            description=f"{title} — sample event created by the demo data loader.",
            category=category,
            venue=venue,
            start_at=start,
            end_at=start + timedelta(hours=hours),
        )
        for name, price, quantity, sale_end in ticket_types:
            event_services.create_ticket_type(
                event=event,
                name=name,
                price=Decimal(price),
                quantity_total=quantity,
                sale_start_at=timezone.now() - timedelta(days=1),
                sale_end_at=sale_end or start,
                max_per_purchase=10,
            )
        return event_services.publish_event(event) if publish else event

    @staticmethod
    def _types(event: Event, *names: str) -> list[TicketType]:
        return [event.ticket_types.get(name=name) for name in names]

    @staticmethod
    def _buy_online(customer: User, event: Event, lines):
        booking = booking_services.create_online_booking(customer=customer, event_id=event.pk, lines=lines)
        payment, _ = booking_services.initiate_online_payment(booking_id=booking.pk, customer=customer)
        booking_services.simulate_payment_result(payment_id=payment.pk, customer=customer, succeed=True)
        booking.refresh_from_db()
        return booking

    def _print_credentials(self) -> None:
        rows = [
            (Role.ADMIN, ADMIN_EMAIL),
            (Role.ORGANIZER, "organizer@demo.test"),
            (Role.ORGANIZER, "organizer2@demo.test"),
            (f"{Role.ORGANIZER} (pending)", "pending.organizer@demo.test"),
            (Role.ATTENDEE, "attendee@demo.test"),
            (Role.ATTENDEE, "attendee2@demo.test"),
            (Role.POINT_OF_SALE, "pos@demo.test"),
            (Role.SCANNER, "scanner@demo.test"),
        ]
        self.stdout.write(f"\nAll demo accounts use the password: {DEMO_PASSWORD}")
        for role, email in rows:
            self.stdout.write(f"  {role:<20} {email}")
