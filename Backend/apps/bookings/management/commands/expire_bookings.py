from django.core.management.base import BaseCommand

from apps.bookings.services import expire_stale_bookings


class Command(BaseCommand):
    help = "Expire unpaid online bookings whose hold has run out and release their tickets."

    def handle(self, *args, **options):
        count = expire_stale_bookings()
        self.stdout.write(self.style.SUCCESS(f"Expired {count} booking(s)."))
