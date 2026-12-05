"""Load demo data in two steps, each applied once:

1. Core scenario: one account per role and a few events whose bookings,
   check-in, refund and payouts the READMEs refer to.
2. Catalogue: more organizers, attendees, staff and 25 more events, with
   randomized (but reproducible) online sales, cash sales, check-ins, refunds
   and payouts, so every screen has realistic volume.
3. Sales history: paid bookings are spread over the last 12 weeks, so the
   dashboard charts have a history to show.

Everything is created through the service layer, so the demo data obeys the
same business rules (inventory, ledger, fees) as real usage. Running the
command again only adds a step that is missing.
"""

import random
from datetime import timedelta
from decimal import ROUND_DOWN, Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.accounts import services as account_services
from apps.accounts.models import OrganizerProfile, Role, User
from apps.bookings import services as booking_services
from apps.events import services as event_services
from apps.bookings.models import Booking, BookingStatus, Payment
from apps.core.exceptions import DomainError
from apps.events.models import Event, EventCategory, EventStatus, TicketType
from apps.finance import services as finance_services
from apps.finance.models import FinancialTransaction, PayoutAccount, PlatformSettings
from apps.finance.selectors import get_organizer_balance
from apps.staff import services as staff_services
from apps.staff.models import PointOfSaleAccount, ScannerAccount
from apps.tickets.models import Ticket, TicketStatus
from apps.tickets.services import check_in_ticket

from . import _demo_catalogue as catalogue

DEMO_PASSWORD = "Demo@12345"
ADMIN_EMAIL = "admin@demo.test"
CATALOGUE_MARKER = catalogue.ORGANIZERS[0][1]  # exists once the catalogue is loaded
HISTORY_WEEKS = 12
HISTORY_MARKER_AGE = timedelta(days=7)  # a sale this old means the history step already ran


class Command(BaseCommand):
    help = "Create demo users for every role plus sample events, bookings, tickets and payouts."

    def handle(self, *args, **options):
        steps = [
            ("Core demo data", lambda: User.objects.filter(email=ADMIN_EMAIL).exists(), self._seed),
            ("Demo catalogue", lambda: User.objects.filter(email=CATALOGUE_MARKER).exists(), self._seed_catalogue),
            (
                "Sales history",
                lambda: Booking.objects.filter(confirmed_at__lt=timezone.now() - HISTORY_MARKER_AGE).exists(),
                self._spread_sales_history,
            ),
        ]
        for label, is_loaded, seed in steps:
            if is_loaded():
                self.stdout.write(self.style.WARNING(f"{label} already loaded; skipped."))
                continue
            with transaction.atomic():
                seed()
            self.stdout.write(self.style.SUCCESS(f"{label} loaded."))
        self._print_summary()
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
    def _seed_catalogue(self) -> None:
        rng = random.Random(20261207)  # fixed seed: the same data on every machine
        now = timezone.now()
        admin = User.objects.get(email=ADMIN_EMAIL)

        organizers = {
            "addis_live": OrganizerProfile.objects.get(user__email="organizer@demo.test"),
            "tech_hub": OrganizerProfile.objects.get(user__email="organizer2@demo.test"),
        }
        for key, email, name, description, phone, website in catalogue.ORGANIZERS:
            organizers[key] = self._organizer(
                email, name, admin, description=description, contact_phone=phone, website=website
            )
        rejected_email, rejected_name = catalogue.REJECTED_ORGANIZER
        rejected = account_services.register_organizer(
            email=rejected_email, password=DEMO_PASSWORD, organization_name=rejected_name
        )
        account_services.reject_organizer(
            rejected.organizer_profile, reviewer=admin, notes="Business registration could not be verified."
        )

        attendees = list(User.objects.filter(email__in=["attendee@demo.test", "attendee2@demo.test"]))
        for number, (first, last) in enumerate(catalogue.ATTENDEES, start=3):
            attendees.append(
                account_services.register_attendee(
                    email=f"attendee{number}@demo.test", password=DEMO_PASSWORD, first_name=first, last_name=last
                )
            )

        to_cancel = []
        for org_key, title, category, venue, days, hours, description, types, status in catalogue.EVENTS:
            event = self._event(
                organizers[org_key],
                title,
                category,
                venue,
                now + timedelta(days=days, hours=rng.choice([0, 2, 4])),
                hours=hours,
                description=description,
                ticket_types=[
                    (name, price, quantity, now + timedelta(days=early) if early else None)
                    for name, price, quantity, early in types
                ],
                publish=status != catalogue.DRAFT,
            )
            if status == catalogue.CANCELLED:
                to_cancel.append(event)

        desks, scanners = self._catalogue_staff(organizers)
        on_sale = list(
            Event.objects.filter(status=EventStatus.PUBLISHED).prefetch_related("ticket_types").order_by("pk")
        )
        confirmed = self._catalogue_sales(rng, on_sale, attendees, desks)
        self._catalogue_check_ins(rng, confirmed, scanners)

        cancelled_ids = {event.pk for event in to_cancel}
        refundable = [b for b in confirmed if b.channel == "online" and b.event_id not in cancelled_ids]
        for booking in rng.sample(refundable, k=min(3, len(refundable))):
            if not booking.tickets.filter(status=TicketStatus.USED).exists():
                booking_services.refund_booking(booking_id=booking.pk, reason="Customer can no longer attend.")
        for event in to_cancel:
            booking_services.cancel_event_and_refund(event_id=event.pk, reason="Venue unavailable.")

        self._catalogue_payouts(organizers, admin)

    @staticmethod
    def _spread_sales_history() -> None:
        """Move every paid booking back by up to 12 weeks, so dashboards show a sales history.

        Demo data only. Each booking moves as a whole (its payments, tickets and
        ledger entries by the same amount), so the order of events inside a
        booking is unchanged. Recent weeks get more sales than older ones.
        """
        rng = random.Random(1207)
        paid = Booking.objects.filter(status__in=[BookingStatus.CONFIRMED, BookingStatus.REFUNDED]).order_by("pk")
        for booking_id in paid.values_list("pk", flat=True):
            shift = timedelta(days=rng.triangular(0, HISTORY_WEEKS * 7 - 1, 0), hours=rng.randint(0, 9))
            back = {"created_at": F("created_at") - shift}
            Booking.objects.filter(pk=booking_id).update(
                **back, confirmed_at=F("confirmed_at") - shift, refunded_at=F("refunded_at") - shift
            )
            Payment.objects.filter(booking_id=booking_id).update(
                **back, processed_at=F("processed_at") - shift, refunded_at=F("refunded_at") - shift
            )
            Ticket.objects.filter(booking_id=booking_id).update(**back)
            # Ledger rows are immutable through the model; a queryset update is used
            # here only to date the demo history, never in application code.
            FinancialTransaction.objects.filter(booking_id=booking_id).update(**back)

    def _catalogue_staff(self, organizers):
        """One box office and one gate scanner per organizer, assigned to all its events."""
        desks: dict[int, PointOfSaleAccount] = {}
        scanners: dict[int, ScannerAccount] = {}
        number = 2
        for key, organizer in organizers.items():
            events = list(organizer.events.exclude(status=EventStatus.DRAFT))
            if key == "addis_live":  # already has pos@ and scanner@ from the core step
                desk = PointOfSaleAccount.objects.get(user__email="pos@demo.test")
                gate = ScannerAccount.objects.get(user__email="scanner@demo.test")
                desk.events.add(*events)
                gate.events.add(*events)
            else:
                name = organizer.organization_name
                desk = staff_services.create_staff_account(
                    PointOfSaleAccount,
                    organizer=organizer,
                    email=f"pos{number}@demo.test",
                    password=DEMO_PASSWORD,
                    display_name=f"{name} Box Office",
                    location="Main entrance",
                    events=events,
                )
                gate = staff_services.create_staff_account(
                    ScannerAccount,
                    organizer=organizer,
                    email=f"scanner{number}@demo.test",
                    password=DEMO_PASSWORD,
                    display_name=f"{name} Gate",
                    events=events,
                )
                number += 1
            for event in events:
                desks[event.pk] = desk
                scanners[event.pk] = gate
        return desks, scanners

    def _catalogue_sales(self, rng, events, attendees, desks) -> list[Booking]:
        """Online bookings (mostly paid, some failed or unpaid) and cash sales for every event."""
        line = booking_services.OrderLine
        confirmed: list[Booking] = []
        for event in events:
            types = list(event.ticket_types.all())

            def pick_lines():
                chosen = rng.sample(types, k=min(len(types), rng.choice([1, 1, 2])))
                return [line(ticket_type.pk, rng.randint(1, 4)) for ticket_type in chosen]

            for _ in range(rng.randint(2, 5)):
                customer = rng.choice(attendees)
                outcome = rng.random()
                try:
                    if outcome < 0.08:  # payment failed: the booking stays pending
                        booking = booking_services.create_online_booking(
                            customer=customer, event_id=event.pk, lines=pick_lines()
                        )
                        payment, _ = booking_services.initiate_online_payment(booking_id=booking.pk, customer=customer)
                        booking_services.simulate_payment_result(
                            payment_id=payment.pk, customer=customer, succeed=False
                        )
                    elif outcome < 0.14:  # booked but not paid yet
                        booking_services.create_online_booking(
                            customer=customer, event_id=event.pk, lines=pick_lines()
                        )
                    else:
                        confirmed.append(self._buy_online(customer, event, pick_lines()))
                except DomainError:  # e.g. a small ticket type sold out: skip this order
                    continue

            desk = desks.get(event.pk)
            for _ in range(rng.randint(1, 3) if desk else 0):
                try:
                    confirmed.append(
                        booking_services.create_pos_sale(
                            pos_account=desk,
                            event_id=event.pk,
                            lines=pick_lines(),
                            customer=booking_services.WalkInCustomer(name=rng.choice(catalogue.WALK_IN_NAMES)),
                        )
                    )
                except DomainError:
                    continue
        return confirmed

    @staticmethod
    def _catalogue_check_ins(rng, bookings, scanners) -> None:
        """Admit about a third of the paid tickets at the gate."""
        for booking in bookings:
            scanner = scanners.get(booking.event_id)
            if scanner is None or rng.random() > 0.35:
                continue
            for ticket in booking.tickets.all()[: rng.randint(1, 2)]:
                check_in_ticket(scanner=scanner, code=ticket.qr_token)

    @staticmethod
    def _catalogue_payouts(organizers, admin: User) -> None:
        """Per organizer: an approved, a rejected and a pending payout request, sized to its balance."""
        minimum = PlatformSettings.load().minimum_payout_amount
        for key, organizer in organizers.items():
            method, provider = catalogue.PAYOUT_PROVIDERS[key]
            account = organizer.payout_accounts.filter(is_default=True).first() or finance_services.save_payout_account(
                PayoutAccount(
                    organizer=organizer,
                    method=method,
                    provider_name=provider,
                    account_name=organizer.organization_name,
                    account_number=f"10002{organizer.pk:08d}",
                    is_default=True,
                )
            )
            plan = [(Decimal("0.40"), "approve"), (Decimal("0.10"), "reject"), (Decimal("0.15"), "pending")]
            if key == "addis_live":  # the core step already gave it an approved and a pending request
                plan = [(Decimal("0.10"), "reject")]
            for share, action in plan:
                available = get_organizer_balance(organizer).available_balance
                amount = (available * share).quantize(Decimal("1"), rounding=ROUND_DOWN)
                if amount < minimum:
                    continue
                payout = finance_services.request_payout(organizer=organizer, payout_account=account, amount=amount)
                if action == "approve":
                    finance_services.approve_payout(
                        payout_id=payout.pk, reviewer=admin, notes="Transferred (simulated)."
                    )
                elif action == "reject":
                    finance_services.reject_payout(
                        payout_id=payout.pk, reviewer=admin, notes="Please confirm the account holder name."
                    )

    # ------------------------------------------------------------------
    def _organizer(self, email: str, name: str, admin: User, **profile) -> OrganizerProfile:
        user = account_services.register_organizer(
            email=email, password=DEMO_PASSWORD, organization_name=name, **profile
        )
        return account_services.approve_organizer(
            user.organizer_profile, reviewer=admin, notes="Demo account"
        )

    def _event(
        self, organizer, title, category, venue, start, *, hours, ticket_types, publish=True, description=""
    ) -> Event:
        event = event_services.create_event(
            organizer=organizer,
            title=title,
            description=description or f"{title} — sample event created by the demo data loader.",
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
                sale_start_at=timezone.now() - timedelta(weeks=HISTORY_WEEKS + 2),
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

    def _print_summary(self) -> None:
        counts = {
            "events": Event.objects.count(),
            "published": Event.objects.filter(status=EventStatus.PUBLISHED).count(),
            "organizers": OrganizerProfile.objects.count(),
            "attendees": User.objects.filter(role=Role.ATTENDEE).count(),
            "bookings": Booking.objects.count(),
            "tickets": Ticket.objects.count(),
        }
        self.stdout.write("\n" + ", ".join(f"{value} {name}" for name, value in counts.items()))

    def _print_credentials(self) -> None:
        rows = [
            (Role.ADMIN, ADMIN_EMAIL),
            (Role.ORGANIZER, "organizer@demo.test … organizer5@demo.test"),
            (f"{Role.ORGANIZER} (pending)", "pending.organizer@demo.test"),
            (f"{Role.ORGANIZER} (rejected)", "rejected.organizer@demo.test"),
            (Role.ATTENDEE, "attendee@demo.test … attendee22@demo.test"),
            (Role.POINT_OF_SALE, "pos@demo.test … pos5@demo.test"),
            (Role.SCANNER, "scanner@demo.test … scanner5@demo.test"),
        ]
        self.stdout.write(f"\nAll demo accounts use the password: {DEMO_PASSWORD}")
        for role, email in rows:
            self.stdout.write(f"  {role:<20} {email}")
