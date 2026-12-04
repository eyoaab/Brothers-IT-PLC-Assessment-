from decimal import Decimal

from django.test import TransactionTestCase

from apps.accounts.models import Role
from apps.core.exceptions import ConflictError, DomainError
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    make_event,
    make_organizer,
    make_payout_account,
    make_ticket_type,
    make_user,
    run_concurrently,
)
from apps.finance import services
from apps.finance.models import (
    FinancialTransaction,
    PayoutRequest,
    PayoutStatus,
    PlatformSettings,
    TransactionType,
)
from apps.finance.selectors import get_organizer_balance


def fund_organizer(organizer, amount="1000.00"):
    """Give the organizer a known balance: one fee-free sale of ``amount``."""
    platform = PlatformSettings.load()
    platform.platform_fee_percent = Decimal("0")
    platform.platform_fee_fixed = Decimal("0")
    platform.minimum_payout_amount = Decimal("100.00")
    platform.save()
    buy_online(make_user(), make_ticket_type(make_event(organizer), price=amount), 1)


class PayoutRequestTests(ApiTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        fund_organizer(self.organizer)
        self.account = make_payout_account(self.organizer)
        self.client = self.client_for(self.organizer.user)
        self.admin = self.client_for(make_user(Role.ADMIN))

    def request_payout(self, amount, account=None):
        return self.client.post(
            "/api/organizer/payouts/", {"payout_account": (account or self.account).pk, "amount": amount}
        )

    def balance(self):
        return self.client.get("/api/organizer/balance/").json()

    def test_valid_request_is_pending_and_reserves_balance(self):
        response = self.request_payout("400.00")

        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["status"], PayoutStatus.PENDING)
        self.assertEqual(self.balance()["available_balance"], "600.00")
        self.assertEqual(self.balance()["ledger_balance"], "1000.00")

    def test_cannot_request_more_than_available_balance(self):
        self.request_payout("700.00")

        response = self.request_payout("400.00")  # only 300.00 left

        self.assertError(response, 400, "insufficient_balance")
        self.assertEqual(response.json()["error"]["details"]["available_balance"], "300.00")

    def test_amount_must_be_positive_and_above_minimum(self):
        self.assertError(self.request_payout("0"), 400, "validation_error")
        self.assertError(self.request_payout("-5"), 400, "validation_error")
        self.assertError(self.request_payout("50.00"), 400, "below_minimum_payout")

    def test_cannot_use_another_organizers_payout_account(self):
        foreign_account = make_payout_account(make_organizer())

        response = self.request_payout("200.00", account=foreign_account)

        self.assertError(response, 400, "validation_error")

    def test_admin_approval_debits_ledger_once(self):
        payout_id = self.request_payout("400.00").json()["id"]

        response = self.admin.post(f"/api/admin/payouts/{payout_id}/approve/", {"notes": "Paid via CBE"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], PayoutStatus.APPROVED)
        self.assertEqual(response.json()["admin_notes"], "Paid via CBE")
        entry = FinancialTransaction.objects.get(payout_request_id=payout_id)
        self.assertEqual((entry.type, entry.amount), (TransactionType.PAYOUT, Decimal("-400.00")))
        balance = self.balance()
        self.assertEqual((balance["paid_out"], balance["available_balance"]), ("400.00", "600.00"))

    def test_rejection_leaves_balance_untouched(self):
        payout_id = self.request_payout("400.00").json()["id"]

        response = self.admin.post(f"/api/admin/payouts/{payout_id}/reject/", {"notes": "Account mismatch"})

        self.assertEqual(response.json()["status"], PayoutStatus.REJECTED)
        self.assertFalse(FinancialTransaction.objects.filter(type=TransactionType.PAYOUT).exists())
        self.assertEqual(self.balance()["available_balance"], "1000.00")

    def test_payouts_cannot_be_processed_twice(self):
        payout_id = self.request_payout("400.00").json()["id"]
        self.admin.post(f"/api/admin/payouts/{payout_id}/approve/")

        again = self.admin.post(f"/api/admin/payouts/{payout_id}/approve/")
        reject = self.admin.post(f"/api/admin/payouts/{payout_id}/reject/")
        cancel = self.client.post(f"/api/organizer/payouts/{payout_id}/cancel/")

        for response in (again, reject, cancel):
            self.assertError(response, 409, "payout_already_processed")
        self.assertEqual(FinancialTransaction.objects.filter(payout_request_id=payout_id).count(), 1)
        self.assertEqual(self.balance()["ledger_balance"], "600.00")

    def test_organizer_can_cancel_a_pending_request(self):
        payout_id = self.request_payout("400.00").json()["id"]

        response = self.client.post(f"/api/organizer/payouts/{payout_id}/cancel/")

        self.assertEqual(response.json()["status"], PayoutStatus.CANCELLED)
        self.assertEqual(self.balance()["available_balance"], "1000.00")

    def test_organizer_cannot_review_payouts(self):
        payout_id = self.request_payout("400.00").json()["id"]

        response = self.client.post(f"/api/admin/payouts/{payout_id}/approve/")

        self.assertEqual(response.status_code, 403)

    def test_payout_history_is_private_to_the_organizer(self):
        payout_id = self.request_payout("400.00").json()["id"]
        rival = self.client_for(make_organizer().user)

        self.assertEqual(rival.get(f"/api/organizer/payouts/{payout_id}/").status_code, 404)
        self.assertEqual(rival.post(f"/api/organizer/payouts/{payout_id}/cancel/").status_code, 404)
        self.assertEqual(len(self.client.get("/api/organizer/payouts/").json()["results"]), 1)
        self.assertEqual(len(self.admin.get("/api/admin/payouts/?status=pending").json()["results"]), 1)


class PayoutAccountTests(ApiTestCase):
    def test_duplicate_payout_account_is_a_validation_error(self):
        organizer = make_organizer()
        client = self.client_for(organizer.user)
        payload = {"provider_name": "Awash Bank", "account_name": "Org", "account_number": "0123456789"}

        first = client.post("/api/organizer/payout-accounts/", payload, format="json")
        second = client.post(
            "/api/organizer/payout-accounts/", {**payload, "provider_name": "awash bank"}, format="json"
        )

        self.assertEqual(first.status_code, 201, first.content)
        self.assertTrue(first.json()["is_default"])  # the first account becomes the default
        self.assertError(second, 400, "validation_error")
        self.assertIn("account_number", second.json()["error"]["details"])


class PayoutConcurrencyTests(TransactionTestCase):
    def setUp(self):
        self.organizer = make_organizer()
        fund_organizer(self.organizer)
        self.account = make_payout_account(self.organizer)
        self.admin = make_user(Role.ADMIN)

    def test_concurrent_requests_cannot_overdraw_the_balance(self):
        results = run_concurrently(
            lambda _: services.request_payout(
                organizer=self.organizer, payout_account=self.account, amount=Decimal("700.00")
            ),
            workers=4,
        )

        self.assertEqual(sum(isinstance(r, PayoutRequest) for r in results), 1)
        self.assertTrue(all(isinstance(r, DomainError) for r in results if isinstance(r, Exception)))
        self.assertGreaterEqual(get_organizer_balance(self.organizer).available_balance, Decimal("0"))

    def test_concurrent_approvals_pay_out_only_once(self):
        payout = services.request_payout(
            organizer=self.organizer, payout_account=self.account, amount=Decimal("500")
        )

        results = run_concurrently(
            lambda _: services.approve_payout(payout_id=payout.pk, reviewer=self.admin), workers=4
        )

        self.assertEqual(sum(isinstance(r, PayoutRequest) for r in results), 1)
        self.assertTrue(all(isinstance(r, ConflictError) for r in results if isinstance(r, Exception)))
        self.assertEqual(FinancialTransaction.objects.filter(type=TransactionType.PAYOUT).count(), 1)
        self.assertEqual(get_organizer_balance(self.organizer).ledger_balance, Decimal("500.00"))
