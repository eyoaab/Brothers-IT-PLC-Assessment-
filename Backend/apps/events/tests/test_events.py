import io
import shutil
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from apps.accounts.models import Role
from apps.core.testing import ApiTestCase, make_event, make_organizer, make_ticket_type, make_user
from apps.events.models import Event, EventCategory, EventStatus


def event_payload(**overrides):
    start = timezone.now() + timedelta(days=30)
    payload = {
        "title": "Ethio Jazz Night",
        "description": "Live music",
        "category": EventCategory.CONCERT,
        "venue": "Fendika Cultural Center",
        "start_at": start.isoformat(),
        "end_at": (start + timedelta(hours=3)).isoformat(),
    }
    payload.update(overrides)
    return payload


class EventOwnershipTests(ApiTestCase):
    def setUp(self):
        self.owner = make_organizer()
        self.intruder = make_organizer()
        self.event = make_event(self.owner, status=EventStatus.DRAFT)
        self.ticket_type = make_ticket_type(self.event, price="250.00")

    def test_created_event_belongs_to_the_authenticated_organizer(self):
        response = self.client_for(self.owner.user).post(
            "/api/events/", event_payload(organizer=self.intruder.pk), format="json"
        )

        self.assertEqual(response.status_code, 201, response.content)
        event = Event.objects.get(pk=response.json()["id"])
        self.assertEqual(event.organizer, self.owner)
        self.assertEqual(event.status, EventStatus.DRAFT)

    def test_other_organizer_cannot_modify_publish_or_cancel_the_event(self):
        client = self.client_for(self.intruder.user)

        responses = [
            client.patch(f"/api/events/{self.event.pk}/", {"title": "Hijacked"}, format="json"),
            client.post(f"/api/events/{self.event.pk}/publish/"),
            client.post(f"/api/events/{self.event.pk}/cancel/"),
        ]

        self.assertEqual([r.status_code for r in responses], [404, 404, 404])
        self.event.refresh_from_db()
        self.assertNotEqual(self.event.title, "Hijacked")
        self.assertEqual(self.event.status, EventStatus.DRAFT)

    def test_other_organizer_cannot_change_ticket_prices(self):
        url = f"/api/events/{self.event.pk}/ticket-types/{self.ticket_type.pk}/"

        intruder = self.client_for(self.intruder.user).patch(url, {"price": "1.00"}, format="json")
        attendee = self.client_for(make_user()).patch(url, {"price": "1.00"}, format="json")

        self.assertEqual(intruder.status_code, 404)
        self.assertEqual(attendee.status_code, 403)
        self.ticket_type.refresh_from_db()
        self.assertEqual(str(self.ticket_type.price), "250.00")

    def test_owner_can_update_ticket_price(self):
        url = f"/api/events/{self.event.pk}/ticket-types/{self.ticket_type.pk}/"

        response = self.client_for(self.owner.user).patch(url, {"price": "300.00"}, format="json")

        self.assertEqual(response.status_code, 200, response.content)
        self.ticket_type.refresh_from_db()
        self.assertEqual(str(self.ticket_type.price), "300.00")

    def test_admin_can_cancel_any_event_but_not_edit_it(self):
        client = self.client_for(make_user(Role.ADMIN))

        edit = client.patch(f"/api/events/{self.event.pk}/", {"title": "x"}, format="json")
        cancel = client.post(f"/api/events/{self.event.pk}/cancel/")

        self.assertEqual(edit.status_code, 403)
        self.assertEqual(cancel.status_code, 200)
        self.assertEqual(cancel.json()["status"], EventStatus.CANCELLED)


class EventLifecycleTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.client = self.client_for(self.organizer.user)

    def test_end_must_be_after_start(self):
        start = timezone.now() + timedelta(days=5)
        payload = event_payload(start_at=start.isoformat(), end_at=(start - timedelta(hours=1)).isoformat())

        response = self.client.post("/api/events/", payload, format="json")

        self.assertError(response, 400, "validation_error")
        self.assertIn("end_at", response.json()["error"]["details"])

    def test_publishing_requires_a_ticket_type(self):
        event = make_event(self.organizer, status=EventStatus.DRAFT)

        without = self.client.post(f"/api/events/{event.pk}/publish/")
        make_ticket_type(event)
        with_ticket = self.client.post(f"/api/events/{event.pk}/publish/")

        self.assertError(without, 400, "event_has_no_ticket_types")
        self.assertEqual(with_ticket.status_code, 200)
        self.assertEqual(with_ticket.json()["status"], EventStatus.PUBLISHED)

    def test_cancelled_event_cannot_be_modified(self):
        event = make_event(self.organizer)
        self.client.post(f"/api/events/{event.pk}/cancel/")

        response = self.client.patch(f"/api/events/{event.pk}/", {"title": "Again"}, format="json")

        self.assertError(response, 409, "event_cancelled")

    def test_ticket_quantity_cannot_drop_below_sold_and_reserved(self):
        event = make_event(self.organizer)
        ticket_type = make_ticket_type(event, quantity=10)
        ticket_type.quantity_sold = 6
        ticket_type.save()

        response = self.client.patch(
            f"/api/events/{event.pk}/ticket-types/{ticket_type.pk}/", {"quantity_total": 5}, format="json"
        )

        self.assertError(response, 400, "quantity_below_committed")

    def test_ticket_sale_window_must_end_before_the_event(self):
        event = make_event(self.organizer)
        payload = {
            "name": "VIP",
            "price": "500.00",
            "quantity_total": 50,
            "sale_start_at": timezone.now().isoformat(),
            "sale_end_at": (event.end_at + timedelta(days=1)).isoformat(),
        }

        response = self.client.post(f"/api/events/{event.pk}/ticket-types/", payload, format="json")

        self.assertError(response, 400, "validation_error")
        self.assertIn("sale_end_at", response.json()["error"]["details"])

    def test_negative_prices_and_quantities_are_rejected(self):
        event = make_event(self.organizer)
        payload = {
            "name": "Bad",
            "price": "-1.00",
            "quantity_total": -5,
            "sale_start_at": timezone.now().isoformat(),
            "sale_end_at": event.start_at.isoformat(),
        }

        response = self.client.post(f"/api/events/{event.pk}/ticket-types/", payload, format="json")

        self.assertError(response, 400, "validation_error")
        self.assertEqual(set(response.json()["error"]["details"]), {"price", "quantity_total"})


class EventScheduleConsistencyTests(ApiTestCase):
    def test_event_cannot_end_before_its_ticket_sales_close(self):
        organizer = make_organizer()
        event = make_event(organizer)
        ticket_type = make_ticket_type(event)
        ticket_type.sale_end_at = event.end_at - timedelta(minutes=30)  # door sales until near the end
        ticket_type.save()

        response = self.client_for(organizer.user).patch(
            f"/api/events/{event.pk}/",
            {"end_at": (event.end_at - timedelta(hours=1)).isoformat()},
            format="json",
        )

        self.assertError(response, 400, "event_ends_before_ticket_sales")

    def test_owner_can_upload_an_event_image(self):
        media_root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media_root, True)
        organizer = make_organizer()
        event = make_event(organizer, status=EventStatus.DRAFT)
        buffer = io.BytesIO()
        Image.new("RGB", (8, 8), "red").save(buffer, format="PNG")
        upload = SimpleUploadedFile("cover.png", buffer.getvalue(), content_type="image/png")

        with self.settings(MEDIA_ROOT=media_root):
            response = self.client_for(organizer.user).patch(
                f"/api/events/{event.pk}/", {"image": upload}, format="multipart"
            )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn("cover", response.json()["image"])


class EventBrowsingTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.concert = make_event(self.organizer, title="Teddy Afro Live", starts_in=timedelta(days=5))
        self.workshop = make_event(
            self.organizer,
            title="Django Workshop",
            category=EventCategory.WORKSHOP,
            starts_in=timedelta(days=40),
        )
        self.draft = make_event(self.organizer, title="Secret Draft", status=EventStatus.DRAFT)
        make_ticket_type(self.concert, price="300.00", quantity=50)
        make_ticket_type(self.concert, price="150.00", quantity=20)

    def titles(self, response):
        return {event["title"] for event in response.json()["results"]}

    def test_public_listing_shows_only_published_events(self):
        response = self.client.get("/api/events/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.titles(response), {"Teddy Afro Live", "Django Workshop"})
        self.assertEqual(self.client.get(f"/api/events/{self.draft.pk}/").status_code, 404)

    def test_owner_sees_their_drafts(self):
        response = self.client_for(self.organizer.user).get("/api/events/?mine=true")

        self.assertIn("Secret Draft", self.titles(response))

    def test_search_by_title_and_filter_by_category_and_date(self):
        search = self.client.get("/api/events/?search=teddy")
        category = self.client.get("/api/events/?category=workshop")
        date_from = (timezone.now() + timedelta(days=20)).date().isoformat()
        by_date = self.client.get(f"/api/events/?date_from={date_from}")

        self.assertEqual(self.titles(search), {"Teddy Afro Live"})
        self.assertEqual(self.titles(category), {"Django Workshop"})
        self.assertEqual(self.titles(by_date), {"Django Workshop"})

    def test_listing_exposes_availability_and_lowest_price(self):
        response = self.client.get("/api/events/?search=teddy")

        event = response.json()["results"][0]
        self.assertEqual(event["tickets_available"], 70)
        self.assertEqual(event["min_price"], "150.00")

    def test_public_ticket_types_hide_internal_sales_counters(self):
        public = self.client.get(f"/api/events/{self.concert.pk}/ticket-types/").json()["results"]
        owner = (
            self.client_for(self.organizer.user)
            .get(f"/api/events/{self.concert.pk}/ticket-types/")
            .json()["results"]
        )

        self.assertIn("quantity_available", public[0])
        self.assertNotIn("quantity_sold", public[0])
        self.assertIn("quantity_sold", owner[0])
