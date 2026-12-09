from rest_framework.test import APITestCase

from apps.accounts.models import Role, User
from apps.core.testing import make_event, make_organizer
from apps.staff.models import PointOfSaleAccount, ScannerAccount


class StaffAccountCreationTests(APITestCase):
    def setUp(self):
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.client.force_authenticate(self.organizer.user)

    def test_organizer_creates_point_of_sale_account(self):
        response = self.client.post(
            "/api/organizer/pos-accounts/",
            {
                "email": "Desk1@Example.test",
                "password": "Str0ng-Desk-Pass!",
                "display_name": "Main desk",
                "location": "Gate A",
                "events": [self.event.pk],
                "is_active": True,  # the website's form always sends it
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        account = PointOfSaleAccount.objects.get()
        self.assertEqual(account.user.email, "desk1@example.test")
        self.assertEqual(account.user.role, Role.POINT_OF_SALE)
        self.assertTrue(account.user.check_password("Str0ng-Desk-Pass!"))
        self.assertEqual(list(account.events.all()), [self.event])
        self.assertEqual(response.data["event_details"][0]["id"], self.event.pk)

    def test_organizer_creates_scanner_account(self):
        response = self.client.post(
            "/api/organizer/scanner-accounts/",
            {"email": "gate@example.test", "password": "Str0ng-Gate-Pass!", "display_name": "Gate"},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(ScannerAccount.objects.get().user.role, Role.SCANNER)

    def test_duplicate_email_is_a_validation_error(self):
        User.objects.create_user(email="taken@example.test", password="x", role=Role.ATTENDEE)
        response = self.client.post(
            "/api/organizer/pos-accounts/",
            {"email": "TAKEN@example.test", "password": "Str0ng-Desk-Pass!", "display_name": "Desk"},
            format="json",
        )

        self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(PointOfSaleAccount.objects.count(), 0)

    def test_account_can_be_created_inactive(self):
        response = self.client.post(
            "/api/organizer/pos-accounts/",
            {"email": "later@example.test", "password": "Str0ng-Desk-Pass!", "display_name": "Desk", "is_active": False},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(PointOfSaleAccount.objects.get().user.is_active)
