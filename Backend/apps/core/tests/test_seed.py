from datetime import timedelta
from io import StringIO

from django.core.management import call_command
from django.db.models import Sum
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import OrganizerProfile
from apps.bookings.models import Booking, BookingItem, BookingStatus
from apps.events.models import Event, EventStatus
from apps.finance.models import PayoutRequest
from apps.finance.selectors import get_organizer_balance
from apps.tickets.models import Ticket


class SeedDemoDataTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_data", stdout=StringIO())

    def test_loads_a_large_catalogue(self):
        self.assertGreaterEqual(Event.objects.filter(status=EventStatus.PUBLISHED).count(), 20)
        self.assertGreaterEqual(OrganizerProfile.objects.count(), 7)
        self.assertGreaterEqual(Booking.objects.filter(status=BookingStatus.CONFIRMED).count(), 60)
        self.assertTrue(Booking.objects.filter(channel="pos").exists())
        self.assertTrue(Booking.objects.filter(status=BookingStatus.REFUNDED).exists())
        self.assertEqual(
            set(PayoutRequest.objects.values_list("status", flat=True)), {"approved", "rejected", "pending"}
        )

    def test_every_paid_booking_has_one_ticket_per_unit(self):
        sold = BookingItem.objects.filter(booking__status=BookingStatus.CONFIRMED).aggregate(n=Sum("quantity"))["n"]
        self.assertEqual(Ticket.objects.filter(booking__status=BookingStatus.CONFIRMED).count(), sold)

    def test_balances_stay_covered(self):
        for organizer in OrganizerProfile.objects.filter(status="approved"):
            self.assertGreaterEqual(get_organizer_balance(organizer).available_balance, 0)

    def test_running_again_adds_nothing(self):
        before = (Event.objects.count(), Booking.objects.count())
        call_command("seed_demo_data", stdout=StringIO())
        self.assertEqual((Event.objects.count(), Booking.objects.count()), before)

    def test_sales_are_spread_over_past_weeks(self):
        weeks_ago = timezone.now() - timedelta(weeks=4)
        confirmed = Booking.objects.filter(status=BookingStatus.CONFIRMED)
        self.assertTrue(confirmed.filter(confirmed_at__lt=weeks_ago).exists())
        self.assertTrue(confirmed.filter(confirmed_at__gte=weeks_ago).exists())
        # A booking moves as a whole: its ledger entries stay next to its confirmation.
        for booking in confirmed.filter(confirmed_at__lt=weeks_ago).prefetch_related("transactions")[:20]:
            for entry in booking.transactions.all():
                self.assertLess(abs(entry.created_at - booking.confirmed_at), timedelta(minutes=1))
