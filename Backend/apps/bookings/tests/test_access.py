from apps.core.testing import (
    ApiTestCase,
    buy_online,
    make_event,
    make_organizer,
    make_ticket_type,
    make_user,
)


class RecordLevelAccessTests(ApiTestCase):
    """Users must never reach bookings, payments or tickets that are not theirs."""

    def setUp(self):
        self.organizer = make_organizer()
        self.ticket_type = make_ticket_type(make_event(self.organizer))
        self.owner = make_user()
        self.booking = buy_online(self.owner, self.ticket_type, 2)
        self.payment = self.booking.payments.get()
        self.ticket = self.booking.tickets.first()
        self.stranger = self.client_for(make_user())

    def test_other_attendee_cannot_see_the_booking_payment_or_tickets(self):
        urls = [
            f"/api/bookings/{self.booking.pk}/",
            f"/api/payments/{self.payment.pk}/",
            f"/api/tickets/{self.ticket.pk}/",
            f"/api/tickets/{self.ticket.pk}/qr/",
        ]
        for url in urls:
            self.assertEqual(self.stranger.get(url).status_code, 404, url)

    def test_other_attendee_lists_are_empty(self):
        for url in ["/api/bookings/", "/api/tickets/", "/api/payments/"]:
            self.assertEqual(self.stranger.get(url).json()["results"], [], url)

    def test_other_attendee_cannot_pay_or_cancel_the_booking(self):
        pay = self.stranger.post(f"/api/bookings/{self.booking.pk}/payments/")
        cancel = self.stranger.post(f"/api/bookings/{self.booking.pk}/cancel/")
        simulate = self.stranger.post(f"/api/payments/{self.payment.pk}/simulate/", {"outcome": "success"})

        self.assertEqual((pay.status_code, cancel.status_code, simulate.status_code), (404, 404, 404))

    def test_owner_can_see_own_records(self):
        client = self.client_for(self.owner)

        self.assertEqual(client.get(f"/api/bookings/{self.booking.pk}/").status_code, 200)
        self.assertEqual(len(client.get("/api/tickets/").json()["results"]), 2)

    def test_other_organizer_cannot_see_bookings_or_tickets_of_the_event(self):
        rival = self.client_for(make_organizer().user)

        self.assertEqual(rival.get(f"/api/bookings/{self.booking.pk}/").status_code, 404)
        self.assertEqual(rival.get("/api/tickets/").json()["results"], [])

    def test_event_owner_can_see_bookings_of_their_event(self):
        response = self.client_for(self.organizer.user).get("/api/bookings/")

        self.assertEqual([b["id"] for b in response.json()["results"]], [self.booking.pk])
