import re

from django.test import TransactionTestCase

from apps.core.exceptions import ConflictError
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    make_event,
    make_organizer,
    make_scanner_account,
    make_ticket_type,
    make_user,
    run_concurrently,
)
from apps.events.models import EventStatus
from apps.tickets import services
from apps.tickets.models import TicketCheckIn, TicketStatus

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class TicketGenerationTests(ApiTestCase):
    def setUp(self):
        self.event = make_event(make_organizer(), title="Great Ethiopian Run")
        self.ticket_type = make_ticket_type(self.event, name="Runner")
        self.attendee = make_user(first_name="Almaz", last_name="Ayana")
        self.booking = buy_online(self.attendee, self.ticket_type, 3)

    def test_each_ticket_gets_a_unique_number_and_qr_identifier(self):
        tickets = list(self.booking.tickets.all())

        self.assertEqual(len(tickets), 3)
        self.assertEqual(len({t.ticket_number for t in tickets}), 3)
        self.assertEqual(len({t.qr_token for t in tickets}), 3)
        self.assertTrue(all(len(t.qr_token) >= 32 for t in tickets))

    def test_qr_identifier_contains_no_customer_or_payment_data(self):
        payment = self.booking.payments.get()
        for ticket in self.booking.tickets.all():
            for secret in (
                self.attendee.email,
                "Almaz",
                self.booking.reference,
                payment.reference,
                str(payment.amount),
            ):
                self.assertNotIn(secret, ticket.qr_token)

    def test_ticket_contains_required_details(self):
        ticket = self.booking.tickets.first()

        body = self.client_for(self.attendee).get(f"/api/tickets/{ticket.pk}/").json()

        self.assertEqual(body["ticket_number"], ticket.ticket_number)
        self.assertEqual(body["qr_code"], ticket.qr_token)
        self.assertEqual(body["event"]["title"], "Great Ethiopian Run")
        self.assertEqual(body["event"]["venue"], self.event.venue)
        self.assertIn("start_at", body["event"])
        self.assertEqual(body["ticket_type"], "Runner")
        self.assertEqual(body["booking_reference"], self.booking.reference)
        self.assertEqual(body["status"], TicketStatus.VALID)
        self.assertTrue(body["qr_svg"].startswith("data:image/svg+xml"))

    def test_qr_code_downloads_as_png(self):
        ticket = self.booking.tickets.first()

        response = self.client_for(self.attendee).get(f"/api/tickets/{ticket.pk}/qr/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "image/png")
        self.assertIn(ticket.ticket_number, response["Content-Disposition"])
        self.assertTrue(response.content.startswith(PNG_SIGNATURE))

    def test_ticket_and_booking_download_as_pdf(self):
        client = self.client_for(self.attendee)
        ticket = self.booking.tickets.first()

        single = client.get(f"/api/tickets/{ticket.pk}/download/")
        booking = client.get(f"/api/bookings/{self.booking.pk}/tickets/download/")

        for response in (single, booking):
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Content-Type"], "application/pdf")
            self.assertTrue(response.content.startswith(b"%PDF"))
        self.assertIn(ticket.ticket_number, single["Content-Disposition"])
        self.assertEqual(len(re.findall(rb"/Type /Page\b(?!s)", booking.content)), 3)  # one page per ticket

    def test_ticket_pdf_renders_every_status_and_long_text(self):
        from apps.tickets.documents import render_tickets_pdf
        from apps.tickets.models import TicketStatus

        self.event.title = "A Very Long Event Title " * 6
        self.event.venue = "An Extremely Long Venue Name, Somewhere Far Away " * 3
        self.event.save(update_fields=["title", "venue"])
        tickets = list(self.booking.tickets.select_related("booking__event__organizer", "booking_item__ticket_type"))
        for ticket, status in zip(tickets, (TicketStatus.VALID, TicketStatus.USED, TicketStatus.CANCELLED), strict=False):
            ticket.status = status

        pdf = render_tickets_pdf(tickets)

        self.assertTrue(pdf.startswith(b"%PDF"))
        self.assertEqual(len(re.findall(rb"/Type /Page\b(?!s)", pdf)), len(tickets))

    def test_printed_times_use_the_event_time_zone(self):
        from datetime import UTC, datetime

        from apps.core.timezones import event_local

        with self.settings(EVENT_TIME_ZONE="Africa/Addis_Ababa"):
            local = event_local(datetime(2026, 12, 19, 18, 54, tzinfo=UTC))
        self.assertEqual((local.hour, local.minute, local.tzname()), (21, 54, "EAT"))

    def test_ticket_pdfs_are_private_and_need_a_paid_booking(self):
        from apps.bookings.services import create_online_booking
        from apps.core.testing import line

        stranger = self.client_for(make_user())
        pending = create_online_booking(
            customer=self.attendee, event_id=self.event.pk, lines=[line(self.ticket_type)]
        )

        self.assertEqual(stranger.get(f"/api/bookings/{self.booking.pk}/tickets/download/").status_code, 404)
        self.assertEqual(
            stranger.get(f"/api/tickets/{self.booking.tickets.first().pk}/download/").status_code, 404
        )
        self.assertError(
            self.client_for(self.attendee).get(f"/api/bookings/{pending.pk}/tickets/download/"),
            409,
            "booking_not_confirmed",
        )

    def test_unpaid_bookings_have_no_tickets(self):
        from apps.bookings.services import create_online_booking
        from apps.core.testing import line

        pending = create_online_booking(
            customer=self.attendee, event_id=self.event.pk, lines=[line(self.ticket_type)]
        )

        self.assertFalse(pending.tickets.exists())


class TicketValidationTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event)
        self.ticket = buy_online(make_user(), self.ticket_type).tickets.get()
        self.scanner = make_scanner_account(self.organizer, events=[self.event])
        self.client = self.client_for(self.scanner.user)

    def validate(self, code):
        return self.client.post("/api/tickets/validate/", {"code": code})

    def test_valid_ticket_is_checked_in(self):
        response = self.validate(self.ticket.qr_token)

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["result"], "valid")
        self.assertEqual(response.json()["ticket"]["ticket_number"], self.ticket.ticket_number)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, TicketStatus.USED)
        self.assertEqual(TicketCheckIn.objects.get(ticket=self.ticket).scanner, self.scanner)

    def test_manually_entered_ticket_number_is_accepted(self):
        self.assertEqual(self.validate(self.ticket.ticket_number.lower()).status_code, 200)

    def test_second_check_in_is_rejected_with_details(self):
        self.validate(self.ticket.qr_token)

        response = self.validate(self.ticket.qr_token)

        self.assertError(response, 409, "ticket_already_used")
        self.assertIn("checked_in_at", response.json()["error"]["details"])
        self.assertEqual(TicketCheckIn.objects.filter(ticket=self.ticket).count(), 1)

    def test_unknown_code_is_not_found(self):
        self.assertError(self.validate("not-a-real-ticket"), 404, "ticket_not_found")

    def test_scanner_cannot_validate_tickets_of_unassigned_events(self):
        outsider = make_scanner_account(self.organizer, events=[make_event(self.organizer)])

        response = self.client_for(outsider.user).post(
            "/api/tickets/validate/", {"code": self.ticket.qr_token}
        )

        self.assertError(response, 403, "event_not_assigned")
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, TicketStatus.VALID)

    def test_cancelled_ticket_and_cancelled_event_are_rejected(self):
        self.event.status = EventStatus.CANCELLED
        self.event.save()
        self.assertError(self.validate(self.ticket.qr_token), 409, "event_cancelled")

        self.ticket.status = TicketStatus.CANCELLED
        self.ticket.save()
        self.assertError(self.validate(self.ticket.qr_token), 409, "ticket_cancelled")

    def test_attendance_records_are_scoped_to_assigned_events(self):
        self.validate(self.ticket.qr_token)
        outsider = make_scanner_account(self.organizer, events=[make_event(self.organizer)])

        own = self.client.get("/api/check-ins/").json()["results"]
        other = self.client_for(outsider.user).get("/api/check-ins/").json()["results"]
        organizer = self.client_for(self.organizer.user).get("/api/check-ins/").json()["results"]

        self.assertEqual([row["ticket_number"] for row in own], [self.ticket.ticket_number])
        self.assertEqual(other, [])
        self.assertEqual(len(organizer), 1)

    def test_scanner_cannot_sell_or_see_finances(self):
        self.assertEqual(self.client.post("/api/pos/sales/", {}, format="json").status_code, 403)
        self.assertEqual(self.client.get("/api/organizer/balance/").status_code, 403)
        self.assertEqual(self.client.get("/api/bookings/").status_code, 403)


class ConcurrentCheckInTests(TransactionTestCase):
    def test_two_scanners_validating_the_same_ticket_simultaneously(self):
        organizer = make_organizer()
        event = make_event(organizer)
        ticket = buy_online(make_user(), make_ticket_type(event)).tickets.get()
        scanners = [make_scanner_account(organizer, events=[event]) for _ in range(2)]

        results = run_concurrently(
            lambda i: services.check_in_ticket(scanner=scanners[i % 2], code=ticket.qr_token), workers=6
        )

        successes = [r for r in results if isinstance(r, TicketCheckIn)]
        errors = [r for r in results if isinstance(r, Exception)]
        self.assertEqual(len(successes), 1)
        self.assertEqual(len(errors), 5)
        self.assertTrue(
            all(isinstance(e, ConflictError) and e.error_code == "ticket_already_used" for e in errors)
        )
        self.assertEqual(TicketCheckIn.objects.filter(ticket=ticket).count(), 1)
