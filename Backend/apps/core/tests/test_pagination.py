import warnings
from datetime import timedelta

from django.core.paginator import UnorderedObjectListWarning
from django.utils import timezone

from apps.accounts.models import Role
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    make_event,
    make_organizer,
    make_payout_account,
    make_pos_account,
    make_scanner_account,
    make_ticket_type,
    make_user,
)

ENVELOPE = {"count", "total_pages", "page", "page_size", "next", "previous", "results"}


class PaginationEnvelopeTests(ApiTestCase):
    def setUp(self):
        organizer = make_organizer()
        start = timezone.now() + timedelta(days=10)
        self.events = [
            make_event(organizer, title=f"Event {n:02d}", start_at=start + timedelta(hours=n)) for n in range(25)
        ]

    def test_first_page_describes_the_whole_list(self):
        body = self.client.get("/api/events/").json()

        self.assertEqual(set(body), ENVELOPE)
        self.assertEqual((body["count"], body["total_pages"], body["page"], body["page_size"]), (25, 2, 1, 20))
        self.assertEqual(len(body["results"]), 20)
        self.assertIsNone(body["previous"])
        self.assertIn("page=2", body["next"])

    def test_page_size_and_page_select_a_slice(self):
        body = self.client.get("/api/events/?page_size=10&page=3").json()

        self.assertEqual((body["page"], body["page_size"], body["total_pages"]), (3, 10, 3))
        self.assertEqual([e["title"] for e in body["results"]], [f"Event {n:02d}" for n in range(20, 25)])
        self.assertIsNone(body["next"])

    def test_pages_do_not_overlap_or_skip_items(self):
        seen = []
        url = "/api/events/?page_size=7"
        while url:
            body = self.client.get(url).json()
            seen += [e["id"] for e in body["results"]]
            url = body["next"]

        self.assertEqual(seen, [e.pk for e in self.events])

    def test_page_size_is_capped_and_last_is_supported(self):
        self.assertEqual(self.client.get("/api/events/?page_size=1000").json()["page_size"], 100)
        self.assertEqual(self.client.get("/api/events/?page=last").json()["page"], 2)

    def test_out_of_range_page_uses_the_error_envelope(self):
        response = self.client.get("/api/events/?page=9")

        self.assertError(response, 404, "invalid_page")
        self.assertEqual(response.json()["error"]["details"]["total_pages"], 2)
        self.assertError(self.client.get("/api/events/?page=abc"), 404, "invalid_page")


class EveryListIsPaginatedTests(ApiTestCase):
    """Each list endpoint returns the envelope with a deterministic order."""

    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        ticket_type = make_ticket_type(self.event)
        buy_online(make_user(), ticket_type, 1)
        make_payout_account(self.organizer)
        self.pos = make_pos_account(self.organizer, events=[self.event])
        self.scanner = make_scanner_account(self.organizer, events=[self.event])

    def assert_paginated(self, client, url):
        with warnings.catch_warnings():
            warnings.simplefilter("error", UnorderedObjectListWarning)
            response = client.get(url)
        self.assertEqual(response.status_code, 200, f"{url}: {response.content[:200]}")
        self.assertEqual(set(response.json()), ENVELOPE, url)

    def test_all_list_endpoints(self):
        organizer = self.client_for(self.organizer.user)
        admin = self.client_for(make_user(Role.ADMIN))
        cases = {
            self.client: ["/api/events/", f"/api/events/{self.event.pk}/ticket-types/"],
            organizer: [
                "/api/bookings/",
                "/api/payments/",
                "/api/pos/sales/",
                "/api/tickets/",
                "/api/check-ins/",
                "/api/organizer/pos-accounts/",
                "/api/organizer/scanner-accounts/",
                "/api/organizer/payout-accounts/",
                "/api/organizer/transactions/",
                "/api/organizer/payouts/",
            ],
            admin: [
                "/api/admin/payouts/",
                "/api/admin/transactions/",
                "/api/admin/organizer-balances/",
                "/api/admin/organizers/",
                "/api/admin/users/",
            ],
            self.client_for(self.pos.user): ["/api/pos/events/"],
            self.client_for(self.scanner.user): ["/api/scanner/events/"],
        }
        for client, urls in cases.items():
            for url in urls:
                with self.subTest(url=url):
                    self.assert_paginated(client, url)
