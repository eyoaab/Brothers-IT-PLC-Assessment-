from decimal import Decimal

from django.core import mail

from apps.accounts.models import Role
from apps.bookings import services
from apps.core.testing import (
    ApiTestCase,
    line,
    make_event,
    make_organizer,
    make_payout_account,
    make_pos_account,
    make_ticket_type,
    make_user,
)
from apps.finance import services as finance_services
from apps.finance.models import PlatformSettings


class NotificationTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer, title="Meskel Concert")
        self.ticket_type = make_ticket_type(self.event)
        self.attendee = make_user()

    def pay(self, succeed: bool):
        booking = services.create_online_booking(
            customer=self.attendee, event_id=self.event.pk, lines=[line(self.ticket_type, 2)]
        )
        payment, _ = services.initiate_online_payment(booking_id=booking.pk, customer=self.attendee)
        with self.captureOnCommitCallbacks(execute=True):
            services.simulate_payment_result(payment_id=payment.pk, customer=self.attendee, succeed=succeed)
        return booking

    def test_confirmation_email_lists_the_tickets(self):
        booking = self.pay(succeed=True)

        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, [self.attendee.email])
        self.assertIn(booking.reference, message.subject)
        for ticket in booking.tickets.all():
            self.assertIn(ticket.ticket_number, message.body)
            self.assertNotIn(ticket.qr_token, message.body)

    def test_failed_payment_sends_nothing(self):
        self.pay(succeed=False)

        self.assertEqual(mail.outbox, [])

    def test_pos_sale_emails_the_customer_only_when_an_address_was_given(self):
        desk = make_pos_account(self.organizer, events=[self.event])
        with self.captureOnCommitCallbacks(execute=True):
            for email in ("", "walkin@example.test"):
                services.create_pos_sale(
                    pos_account=desk,
                    event_id=self.event.pk,
                    lines=[line(self.ticket_type)],
                    customer=services.WalkInCustomer(name="Walk-in", email=email),
                )

        self.assertEqual([m.to for m in mail.outbox], [["walkin@example.test"]])

    def test_organizer_review_and_payout_decisions_are_emailed(self):
        admin = make_user(Role.ADMIN)
        pending = make_organizer(approved=False)
        PlatformSettings.objects.update_or_create(pk=1, defaults={"minimum_payout_amount": Decimal("1.00")})
        self.pay(succeed=True)
        mail.outbox.clear()
        account = make_payout_account(self.organizer)
        payout = finance_services.request_payout(
            organizer=self.organizer, payout_account=account, amount=Decimal("10.00")
        )

        with self.captureOnCommitCallbacks(execute=True):
            self.client_for(admin).post(f"/api/admin/organizers/{pending.pk}/approve/")
            finance_services.reject_payout(payout_id=payout.pk, reviewer=admin, notes="Wrong account")

        self.assertEqual([m.to for m in mail.outbox], [[pending.user.email], [self.organizer.user.email]])
        self.assertIn("approved", mail.outbox[0].subject)
        self.assertIn("Wrong account", mail.outbox[1].body)
