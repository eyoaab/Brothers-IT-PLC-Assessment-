# Backend — Ticket Sales and Event Booking API

Django REST Framework API for the Brothers IT PLC assessment: multi-organizer
event ticketing with online and point-of-sale sales, QR e-tickets, entrance
scanning, platform fees and admin-approved organizer payouts.

**Stack:** Python 3.13 · Django 5.2 · Django REST Framework · SimpleJWT ·
PostgreSQL 17 · drf-spectacular (OpenAPI) · segno (QR codes) · Docker Compose

---

## 1. Quick start

```sh
# 1. Clone
git clone <repository-url> && cd "<repository>"

# 2. Configure environment (optional: the defaults work for local use)
cp Backend/.env.example Backend/.env

# 3. Start everything (PostgreSQL + API + React frontend)
docker compose up --build            # from the repository root
#    ...or only the API and database:
cd Backend && docker compose up --build
```

| What | URL |
|---|---|
| API | <http://localhost:8000/api/> |
| Swagger UI | <http://localhost:8000/api/docs/> |
| ReDoc | <http://localhost:8000/api/redoc/> |
| OpenAPI schema (YAML) | <http://localhost:8000/api/schema/> — also committed as [`docs/openapi.yaml`](docs/openapi.yaml) |
| Django admin | <http://localhost:8000/admin/> |
| Frontend (root compose) | <http://localhost:5173/> |

Run the commands below from the directory whose `docker-compose.yml` you started
(repository root or `Backend/`).

### Database migrations

Migrations run automatically when the backend container starts
(`docker/entrypoint.sh` runs `migrate`; set `RUN_MIGRATIONS=false` to disable).
To run them by hand, or after creating new ones:

```sh
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py makemigrations   # after model changes
```

### Create an administrator

```sh
docker compose exec backend python manage.py createsuperuser
```

`createsuperuser` always creates an account with the `admin` role.

### Load demo data

```sh
docker compose exec backend python manage.py seed_demo_data
```

Creates accounts for every role, six events (published, draft and cancelled),
ticket types, paid online bookings, a pending and a failed booking, a cash sale,
a check-in, and approved and pending payouts. Running it again does nothing.

**Test credentials** (all use the password `Demo@12345`):

| Role | Email |
|---|---|
| Administrator | `admin@demo.test` |
| Organizer (approved) | `organizer@demo.test` |
| Organizer (approved, second tenant) | `organizer2@demo.test` |
| Organizer (pending approval) | `pending.organizer@demo.test` |
| Attendee | `attendee@demo.test`, `attendee2@demo.test` |
| Point of sale | `pos@demo.test` |
| Scanner | `scanner@demo.test` |

### Run the automated tests

```sh
docker compose exec -e DJANGO_LOG_LEVEL=ERROR backend python manage.py test
```

The suite (159 tests) runs against **PostgreSQL**, including the concurrency
tests, which start real threads with separate database connections. Linting:
`ruff check . && ruff format --check .` (configured in `pyproject.toml`).

### Other commands

```sh
# Regenerate the committed OpenAPI file after API changes
docker compose exec backend python manage.py spectacular --validate --fail-on-warn --file docs/openapi.yaml
```

```sh
# Release stock held by unpaid bookings whose hold expired (also happens lazily on every sale)
docker compose exec backend python manage.py expire_bookings
```

### Environment variables

See [`.env.example`](.env.example). Notable ones: `DJANGO_SECRET_KEY` (required
when `DJANGO_DEBUG=false`), `POSTGRES_*`, `CORS_ALLOWED_ORIGINS`,
`JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS`, `BOOKING_HOLD_MINUTES` (default 15),
`AUTH_THROTTLE_RATE`, and the `EMAIL_*` / `DEFAULT_FROM_EMAIL` settings for
notifications. With `DJANGO_DEBUG=false` the image runs gunicorn,
collects static files and serves them with WhiteNoise.

---

## 2. Architecture

```
Backend/
├── config/                 settings (all from env vars), root URLs, WSGI/ASGI
├── docker/entrypoint.sh    migrate → collectstatic → exec CMD
└── apps/
    ├── core/               shared: base model, money helpers, error envelope,
    │                       pagination, health check, demo data command, test helpers
    ├── accounts/           User (email login + role), OrganizerProfile, approval workflow,
    │                       JWT auth endpoints, role permission classes
    ├── events/             Event, TicketType, filters
    ├── staff/              PointOfSaleAccount, ScannerAccount, event assignment
    ├── bookings/           Booking, BookingItem, Payment; online and POS sale use cases
    ├── tickets/            Ticket, TicketCheckIn, QR rendering, validation
    ├── finance/            PlatformSettings, FinancialTransaction ledger, payouts
    └── dashboard/          role-specific dashboards, event statistics
```

Each app follows the same layering:

| Layer | File | Responsibility |
|---|---|---|
| Models | `models.py` | Schema, database constraints, small domain properties |
| Selectors | `selectors.py` | Read queries, including **record-level access scoping** per role |
| Services | `services.py` | Write use cases: validation of business rules, transactions, row locks |
| API | `serializers.py`, `views.py`, `urls.py` | Input validation, HTTP mapping; views stay thin |

Business rules live in services, never in views or serializers, so they are
reused by the API, the demo loader, and the tests. Services raise `DomainError`
subclasses (`ConflictError` → 409, `ForbiddenError` → 403, `NotFoundError` →
404) and the API turns them into one consistent error shape.

### Authentication and authorization

* JWT (SimpleJWT): `POST /api/auth/login/` returns `access` + `refresh` + the
  user; logout blacklists the refresh token; refresh tokens rotate. Passwords
  are hashed with Django's PBKDF2 and checked by its password validators.
  Login and registration are rate-limited.
* Changing a password, an organizer resetting a staff password, and
  deactivating an account all **revoke every refresh token** of that user.
  Inactive users are also rejected on every request, so deactivation is
  immediate.
* **Role** (`admin`, `organizer`, `attendee`, `pos`, `scanner`) is stored on
  the user and can never be set by a client: each registration endpoint fixes
  it, and staff accounts are created by organizers.
* Two levels of enforcement, both on the backend:
  1. **Role permissions** (`accounts/permissions.py`) decide who can call an
     endpoint at all, e.g. only `pos` may `POST /api/pos/sales/`, only approved
     organizers may create events.
  2. **Record scoping** (`*/selectors.py`) decides which rows a user can see.
     Every queryset is filtered by owner (attendee → own bookings, organizer →
     own events, POS → own sales, scanner → assigned events). Records outside
     that scope return **404**, which also hides that they exist.
* Organizers register as `pending`; an admin must approve them before they can
  create events, staff accounts or payouts.

### Error format

Every error response uses the same envelope:

```json
{"error": {"code": "insufficient_inventory", "message": "Only 2 'VIP' tickets are left.", "details": {"available": 2}}}
```

Validation errors use `code: "validation_error"` with field errors in `details`.
The envelope also covers unknown `/api/` paths (`404 not_found`), database
constraint conflicts (`409 conflict`) and unexpected failures (`500
server_error`, logged with the traceback but never exposed to the client).

---

## 3. Database design

```mermaid
erDiagram
    User ||--o| OrganizerProfile : "is (organizer)"
    User ||--o| PointOfSaleAccount : "is (pos)"
    User ||--o| ScannerAccount : "is (scanner)"
    OrganizerProfile ||--o{ Event : owns
    OrganizerProfile ||--o{ PointOfSaleAccount : creates
    OrganizerProfile ||--o{ ScannerAccount : creates
    PointOfSaleAccount }o--o{ Event : "assigned to"
    ScannerAccount }o--o{ Event : "assigned to"
    Event ||--o{ TicketType : has
    Event ||--o{ Booking : "sold for"
    User ||--o{ Booking : "buys online"
    PointOfSaleAccount ||--o{ Booking : "sells"
    Booking ||--|{ BookingItem : contains
    TicketType ||--o{ BookingItem : "priced from"
    Booking ||--o{ Payment : "paid by"
    Booking ||--o{ Ticket : issues
    BookingItem ||--o{ Ticket : "one per unit"
    Ticket ||--o| TicketCheckIn : "checked in once"
    ScannerAccount ||--o{ TicketCheckIn : records
    OrganizerProfile ||--o{ FinancialTransaction : ledger
    Booking ||--o{ FinancialTransaction : "sale + fee (+ reversal)"
    OrganizerProfile ||--o{ PayoutAccount : registers
    OrganizerProfile ||--o{ PayoutRequest : submits
    PayoutAccount ||--o{ PayoutRequest : receives
    PayoutRequest ||--o| FinancialTransaction : "debit on approval"
```

| Model | Purpose and key rules |
|---|---|
| `User` | Email login (case-insensitive unique), `role`. |
| `OrganizerProfile` | Business profile + approval status (`pending/approved/rejected`), reviewer and notes. |
| `Event` | Title, description, category, venue, start/end, optional image, status (`draft/published/cancelled`). Check: `end_at > start_at`; an event cannot be moved to end before its ticket sales close. |
| `TicketType` | Price (`Decimal(12,2)`), `quantity_total`, `quantity_sold`, `quantity_reserved`, sale window, `max_per_purchase`. Checks: price ≥ 0, `sold + reserved ≤ total`, counters non-negative, sale end after start; name unique per event. |
| `Booking` | One order for one event. `channel` (`online`/`pos`), status (`pending/confirmed/cancelled/expired/refunded`), `total_amount`, hold `expires_at`, `refunded_at`. Check: online bookings have a customer and no POS account; POS bookings have a POS account. |
| `BookingItem` | Ticket type, quantity, **`unit_price` snapshot** at purchase time. |
| `Payment` | `method` (`online`/`cash`), status (`pending/succeeded/failed/refunded`), amount, failure reason, refund time and reason. Partial unique indexes: at most **one succeeded** and **one pending** payment per booking. Failed attempts are kept as history. |
| `Ticket` | Unique `ticket_number` (human readable) and unique random `qr_token`; status (`valid/used/cancelled`). |
| `TicketCheckIn` | **One-to-one** with ticket ⇒ a ticket can never be checked in twice. |
| `PointOfSaleAccount` / `ScannerAccount` | Login (one-to-one user), owning organizer, M2M assigned events. |
| `PlatformSettings` | Singleton: fee % + fixed fee per ticket, minimum payout, currency. |
| `FinancialTransaction` | Append-only **ledger**. Signed amounts from the organizer's view: `ticket_sale` (+), `platform_fee` (−), `payout` (−), and on a refund the exact reversal `refund` (−sale) and `fee_refund` (+fee). Unique per (booking, type) and per payout; a check constraint ties sign and source to the type. Updates/deletes are refused in code. |
| `PayoutAccount` | Organizer's bank / mobile money destination; one default per organizer. |
| `PayoutRequest` | Amount, account, status (`pending/approved/rejected/cancelled`), admin notes, reviewer. |

Indexes back the hot queries: events by `(status, start_at)` and
`(organizer, status)`; bookings by `(event, status)`, `(customer, created)`,
`(point_of_sale, created)`, `(status, expires_at)`; ledger by
`(organizer, type)` and `(organizer, created)`; payouts by `(organizer, status)`.
Foreign keys use `PROTECT` so financial and sales history can never be
deleted by cascade.

**No duplicated financial state.** Balances are never stored: an organizer's
balance is `SUM(ledger.amount)`. The only copied values are facts that must
not change later — `BookingItem.unit_price` (price at purchase time) and the
fee written to the ledger (fee rules at sale time).

---

## 4. Key flows and how correctness is protected

### Ticket inventory under concurrency

Every sale runs in one transaction that locks rows in a fixed order —
**event → its ticket types → booking → payment** — using `SELECT … FOR UPDATE`.
Locking the event serializes sales of the same event (the transactions are a
few milliseconds), prevents a sale interleaving with the event's cancellation,
and the fixed order rules out deadlocks. Availability is checked *after*
taking the locks, and the `sold + reserved ≤ total` check constraint is a final
database-level guard. `apps/bookings/tests/test_concurrency.py` fires 12
simultaneous buyers (online and POS) at 5 tickets: exactly 5 succeed.

### Online sale (simulated payment)

1. `POST /api/bookings/` with `{event, items: [{ticket_type, quantity}]}` —
   the client sends **no prices**. The server validates the event (published,
   not ended), sale windows, `max_per_purchase` and stock, computes the total
   from stored prices, and **reserves** the tickets (`quantity_reserved`) for
   `BOOKING_HOLD_MINUTES`.
2. `POST /api/bookings/{id}/payments/` opens a payment for the booking's
   server-computed total. Idempotent: an existing open payment is returned.
3. `POST /api/payments/{id}/simulate/` with `{"outcome": "success" | "failure"}`
   plays the gateway. Success: reserved → sold, booking `confirmed`, e-tickets
   issued, ledger entries written — all in one transaction. A payment is
   processed **exactly once** (row lock + status check + unique "one succeeded
   payment per booking" index); repeats get `409 payment_already_processed`.
   Failure leaves the booking pending so the attendee can retry until the hold
   expires. Paying an expired hold or a cancelled event fails the payment and
   releases the stock.
4. Expired holds are released lazily at the start of every sale of that event,
   and by `manage.py expire_bookings`.

### Point-of-sale sale

`POST /api/pos/sales/` — allowed only for events assigned to that POS account.
The booking is created `confirmed` with channel `pos`, a `cash` payment
recorded by the POS user, tickets issued and ledger entries written. Cash sales
can never be online payments: the channel/seller check constraint and the
service set the method from the channel.

### E-tickets and QR codes

One `Ticket` per admission, created only when a booking is confirmed. The QR
code encodes only the ticket's random 32-character `qr_token` — no customer,
event or payment data. `GET /api/tickets/{id}/` includes an SVG data URI;
`GET /api/tickets/{id}/qr/` downloads the QR as PNG. The printable e-ticket —
event, venue, date and time, ticket type, ticket number, booking reference,
holder, status and QR code — downloads as a PDF from
`GET /api/tickets/{id}/download/`, or for a whole paid booking (one page per
ticket) from `GET /api/bookings/{id}/tickets/download/`.

### Check-in

`POST /api/tickets/validate/ {code}` accepts the scanned token or a typed
ticket number. It verifies the ticket exists, belongs to an event assigned to
this scanner (403 otherwise), is not cancelled, its booking is confirmed and
the event is not cancelled, then marks it used and creates the check-in. The
ticket row is locked during the check, so simultaneous scans are serialized:
one succeeds, the rest get `409 ticket_already_used` with the original check-in
time; the one-to-one `TicketCheckIn` is the database backstop (tested with 6
concurrent scans).

### Fees, balances and payouts

* On each paid booking the ledger gets `ticket_sale = +gross` and
  `platform_fee = −(gross × fee% + fixed × tickets)`, capped at the gross and
  rounded half-up to cents. All money is `Decimal`; floats are rejected.
* **Balance** = sales − fees − approved payouts = `SUM(ledger)`.
  **Available balance** = balance − pending payout requests.
* `POST /api/organizer/payouts/` locks the organizer row, recomputes the
  available balance and rejects requests above it (`insufficient_balance`) or
  below the platform minimum. Pending requests reserve the amount, so the same
  money cannot be requested twice — even concurrently (tested).
* Admin `approve` locks the organizer and the request, requires `pending`, and
  writes the single `payout` ledger debit (unique per request). `reject` and the
  organizer's `cancel` write nothing to the ledger, so the balance is untouched.
  Processing a request twice returns `409 payout_already_processed`.

### Refunds (simulated)

* `POST /api/bookings/{id}/refund/ {reason?}` — the event's organizer or an
  admin refunds a **confirmed** booking (online or cash). In one transaction,
  under the same event → ticket types → booking lock order as sales: tickets
  become `cancelled` (they then fail validation), the sold stock goes back on
  sale, the payment and booking become `refunded`, and the ledger gets
  `refund = −sale` and `fee_refund = +fee`. The platform returns its fee, so a
  refunded booking nets to exactly zero. Bookings with a used ticket cannot be
  refunded (`409 tickets_already_used`); a second refund gets
  `409 booking_not_refundable` (tested with 4 concurrent refunds).
* **Cancelling an event** (`POST /api/events/{id}/cancel/ {reason?}`) now
  cancels unpaid bookings and refunds every paid one — including bookings with
  used tickets — in the same transaction, and returns `refunded_bookings`.
* Balances report `gross_revenue` and `platform_fees` net of refunds, plus a
  separate `refunds` figure. A refund after a payout can push an organizer's
  balance below zero; new payouts are then refused until sales cover it.

### Sales reports (CSV)

`GET /api/reports/sales/` streams paid and refunded bookings as CSV: reference,
dates, event, organizer, channel, POS desk, customer, ticket count, status,
gross, platform fee, refunded amount, fee returned and net to organizer — all
money from the ledger. Filters are the same as `/api/bookings/` (`event`,
`channel`, `status`, `point_of_sale`, `created_from`, `created_to`).
`GET /api/reports/transactions/` exports ledger entries (filters as the
transaction lists). Organizers get their own data, admins everything. Cells
starting with `= + - @` are prefixed with `'` against spreadsheet formula
injection.

### Email notifications

Sent with Django's mail framework after the database transaction commits, so a
rolled-back operation never emails and a mail failure is logged without
undoing the operation. Triggers: booking confirmed (online, and POS when an
email was given; lists ticket numbers, never QR tokens), booking refunded,
organizer approved/rejected, payout approved/rejected. The default
`EMAIL_BACKEND` prints messages to the backend logs (`docker compose logs
backend`); set the SMTP variables in `.env` to send real mail.

---

## 5. API reference

Full, interactive documentation: **<http://localhost:8000/api/docs/>**. Most
list endpoints support `?search=`, `?ordering=` and field filters.

**Pagination.** Every list endpoint is paginated (the CSV exports stream the
whole result instead). `?page=` selects a page (`?page=last` works too),
`?page_size=` sets its size (default 20, max 100). Every list has a stable,
unique sort order, so walking the pages never repeats or skips a record.

```json
{
  "count": 57, "total_pages": 3, "page": 2, "page_size": 20,
  "next": "http://localhost:8000/api/events/?page=3",
  "previous": "http://localhost:8000/api/events/?page=1",
  "results": [ ... ]
}
```

A page past the end, or a non-numeric page, returns
`404 {"error": {"code": "invalid_page", "details": {"page", "total_pages"}}}`.

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| POST | `/api/auth/register/` | anyone | Register an attendee |
| POST | `/api/auth/register/organizer/` | anyone | Register an organizer (pending approval) |
| POST | `/api/auth/login/` | anyone | Get JWT pair + user |
| POST | `/api/auth/refresh/` | anyone | Rotate tokens |
| POST | `/api/auth/logout/` | authenticated | Revoke a refresh token |
| GET/PATCH | `/api/auth/me/` | authenticated | Current user / update profile |
| POST | `/api/auth/change-password/` | authenticated | Change password; revokes all sessions, returns a new token pair |
| GET | `/api/events/` | anyone | Published events (`search`, `category`, `date_from`, `date_to`, `mine`, `status`) |
| POST | `/api/events/` | approved organizer | Create an event (draft) |
| GET/PATCH | `/api/events/{id}/` | anyone / owner | Event details with ticket availability / update |
| POST | `/api/events/{id}/publish/` | owner | Publish (needs ≥ 1 ticket type) |
| POST | `/api/events/{id}/cancel/` | owner, admin | Cancel; cancels unpaid and refunds paid bookings |
| GET | `/api/events/{id}/stats/` | owner, admin | Sales and attendance per ticket type |
| GET/POST | `/api/events/{id}/ticket-types/` | anyone / owner | List / create ticket types |
| GET/PATCH/DELETE | `/api/events/{id}/ticket-types/{tt}/` | anyone / owner | Retrieve / update / delete (if unsold) |
| GET/POST | `/api/bookings/` | scoped / attendee | List accessible bookings / create a booking |
| GET | `/api/bookings/{id}/` | scoped | Booking with items, payments and tickets |
| POST | `/api/bookings/{id}/payments/` | attendee (owner) | Initiate simulated payment |
| POST | `/api/bookings/{id}/cancel/` | attendee (owner) | Cancel an unpaid booking |
| GET | `/api/bookings/{id}/tickets/download/` | scoped | All e-tickets of a paid booking as PDF |
| POST | `/api/bookings/{id}/refund/` | event owner, admin | Refund a paid booking (simulated) |
| GET | `/api/payments/` | scoped | Payment history |
| POST | `/api/payments/{id}/simulate/` | attendee (owner) | Simulate gateway result |
| GET | `/api/pos/events/` | pos | Assigned published events with ticket types |
| GET/POST | `/api/pos/sales/` | pos (own) · organizer · admin / pos | List POS sales / record a cash sale |
| GET | `/api/tickets/` | scoped | Accessible e-tickets |
| GET | `/api/tickets/{id}/` · `/qr/` · `/download/` | scoped | Ticket with QR SVG · QR PNG · printable PDF e-ticket |
| POST | `/api/tickets/validate/` | scanner | Validate and check in a ticket |
| GET | `/api/scanner/events/` | scanner | Assigned events |
| GET | `/api/check-ins/` | scanner · organizer · admin | Attendance records |
| GET/PATCH | `/api/organizer/profile/` | organizer | Organizer profile |
| CRUD | `/api/organizer/pos-accounts/` · `/scanner-accounts/` | approved organizer | Staff accounts and event assignment |
| CRUD | `/api/organizer/payout-accounts/` | approved organizer | Payout destinations |
| GET | `/api/organizer/balance/` | approved organizer | Balance from the ledger |
| GET | `/api/organizer/transactions/` | approved organizer | Ledger entries |
| GET/POST | `/api/organizer/payouts/` | approved organizer | Payout history / submit request |
| POST | `/api/organizer/payouts/{id}/cancel/` | approved organizer | Withdraw a pending request |
| GET | `/api/admin/payouts/` | admin | All payout requests |
| POST | `/api/admin/payouts/{id}/approve/` · `/reject/` | admin | Review a payout |
| GET | `/api/admin/transactions/` | admin | Ledger of all organizers |
| GET | `/api/admin/organizer-balances/` | admin | Every organizer's balance |
| GET/PATCH | `/api/admin/settings/` | admin | Platform fees and minimum payout |
| GET | `/api/admin/organizers/` | admin | Organizer applications (`?status=pending`) |
| POST | `/api/admin/organizers/{id}/approve/` · `/reject/` | admin | Review an organizer |
| GET/PATCH | `/api/admin/users/` | admin | Users; activate / deactivate |
| GET | `/api/dashboard/` | authenticated | Role-specific dashboard |
| GET | `/api/reports/sales/` · `/transactions/` | approved organizer, admin | CSV exports of sales and ledger entries |

---

## 6. Known limitations

* **Payments and payouts are simulated**, as the brief requires; there is no
  gateway or bank integration. Any attendee can trigger the "gateway result" for
  their own payment.
* **Refunds are simulated** and always full-booking; partial refunds (single
  tickets) are not supported.
* **Single currency** (`PlatformSettings.currency`, ETB by default). Changing it
  relabels figures; it does not convert amounts.
* Sales of the *same event* are serialized by the event row lock. This is
  simple and safe at assessment scale; very large on-sales would call for
  per-ticket-type locks or atomic conditional updates.
* Expired holds are released lazily on the next sale of the event (or by
  `expire_bookings`); there is no background scheduler, so an expired hold may
  show as reserved in reports until then.
* Check-ins are not restricted to the event's date/time window.
* After a password change, an already-issued **access** token keeps working
  until it expires (`JWT_ACCESS_MINUTES`, default 30); refresh tokens are
  revoked immediately. Deactivation takes effect immediately.
* Administrators can view and cancel any event but do not edit organizers'
  event content.
* Event images are stored on the local filesystem (a Docker volume), not in
  object storage.
