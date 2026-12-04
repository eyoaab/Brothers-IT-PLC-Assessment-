import csv
import io
from decimal import Decimal

from apps.accounts.models import Role
from apps.bookings import services
from apps.core.testing import (
    ApiTestCase,
    buy_online,
    line,
    make_event,
    make_organizer,
    make_pos_account,
    make_ticket_type,
    make_user,
)
from apps.finance.models import PlatformSettings


def read_csv(response) -> list[dict[str, str]]:
    content = b"".join(response.streaming_content).decode()
    return list(csv.DictReader(io.StringIO(content)))


class SalesReportTests(ApiTestCase):
    def setUp(self):
        platform = PlatformSettings.load()
        platform.platform_fee_percent = Decimal("10.00")
        platform.platform_fee_fixed = Decimal("0")
        platform.save()
        self.organizer = make_organizer()
        self.event = make_event(self.organizer)
        self.ticket_type = make_ticket_type(self.event, price="100.00")
        self.online = buy_online(make_user(), self.ticket_type, 2)
        self.desk = make_pos_account(self.organizer, events=[self.event])
        self.cash = services.create_pos_sale(
            pos_account=self.desk,
            event_id=self.event.pk,
            lines=[line(self.ticket_type, 1)],
            customer=services.WalkInCustomer(name='=HYPERLINK("http://evil.test","click")'),
        )
        services.refund_booking(booking_id=self.cash.pk, reason="Changed mind")
        services.create_online_booking(
            customer=make_user(), event_id=self.event.pk, lines=[line(self.ticket_type)]
        )
        buy_online(make_user(), make_ticket_type(make_event(make_organizer()), price="999.00"), 1)
        self.client = self.client_for(self.organizer.user)

    def test_sales_report_contains_own_paid_and_refunded_bookings_with_ledger_amounts(self):
        response = self.client.get("/api/reports/sales/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response["Content-Type"].startswith("text/csv"))
        self.assertIn("attachment", response["Content-Disposition"])
        rows = {row["booking_reference"]: row for row in read_csv(response)}
        self.assertEqual(
            set(rows), {self.online.reference, self.cash.reference}
        )  # no pending, no other organizer
        online = rows[self.online.reference]
        self.assertEqual(
            (online["tickets"], online["gross_amount"], online["platform_fee"], online["net_to_organizer"]),
            ("2", "200.00", "20.00", "180.00"),
        )
        cash = rows[self.cash.reference]
        self.assertEqual(
            (cash["status"], cash["channel"], cash["point_of_sale"]),
            ("refunded", "pos", self.desk.display_name),
        )
        self.assertEqual(
            (cash["refunded_amount"], cash["fee_returned"], cash["net_to_organizer"]),
            ("100.00", "10.00", "0.00"),
        )

    def test_user_text_cannot_inject_spreadsheet_formulas(self):
        rows = read_csv(self.client.get("/api/reports/sales/"))

        names = [row["customer_name"] for row in rows]
        self.assertIn('\'=HYPERLINK("http://evil.test","click")', names)

    def test_reports_can_be_filtered(self):
        rows = read_csv(self.client.get("/api/reports/sales/?channel=online"))

        self.assertEqual([row["booking_reference"] for row in rows], [self.online.reference])

    def test_ledger_export(self):
        rows = read_csv(self.client.get("/api/reports/transactions/"))

        self.assertEqual(
            sorted(row["type"] for row in rows),
            ["fee_refund", "platform_fee", "platform_fee", "refund", "ticket_sale", "ticket_sale"],
        )
        self.assertEqual(sum(Decimal(row["amount"]) for row in rows), Decimal("180.00"))

    def test_admin_sees_everything_and_other_roles_are_refused(self):
        admin_rows = read_csv(self.client_for(make_user(Role.ADMIN)).get("/api/reports/sales/"))

        self.assertEqual(len(admin_rows), 3)
        for role in (Role.ATTENDEE, Role.POINT_OF_SALE, Role.SCANNER):
            self.assertEqual(self.client_for(make_user(role)).get("/api/reports/sales/").status_code, 403)
