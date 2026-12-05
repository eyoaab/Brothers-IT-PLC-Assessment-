# Backend — Ticket Sales and Event Booking API

Django REST Framework API for multi-organizer ticketing. It covers online and
point-of-sale sales, QR e-tickets, gate check-in, platform fees and
admin-approved payouts.

**Stack:** Python 3.13 · Django 5.2 · Django REST Framework · SimpleJWT ·
PostgreSQL 17 · drf-spectacular (OpenAPI) · segno (QR codes) · Docker

| Section | |
|---|---|
| [1. Running](#1-running) | Start, migrate, seed, environment variables |
| [2. Architecture](#2-architecture) | App layout, layering, authorization, errors |
| [3. Database design](#3-database-design) | Diagram, models, constraints, indexes |
| [4. Key flows](#4-key-flows-and-how-correctness-is-protected) | Concurrency, sales, tickets, check-in, money |
| [5. Optional features](#5-optional-features) | Refunds, CSV reports, emails |
| [6. API reference](#6-api-reference) | Every endpoint, who can call it |
| [7. Tests](#7-tests) | What is tested, and where |
| [8. Known limitations](#8-known-limitations) | |

---

## 1. Running

The full stack (database, API and frontend) starts from the repository root.
See the [root README](../README.md#quick-start). To run only the API and its
database:

```sh
git clone https://github.com/eyoaab/Brothers-IT-PLC-Assessment-
cd Brothers-IT-PLC-Assessment-/Backend
cp .env.example .env          # optional: defaults use the PostgreSQL container
docker compose up --build
```

Run the commands below from the folder whose `docker-compose.yml` you started.

| Task | Command |
|---|---|
| Load demo data (safe to repeat) | `docker compose exec backend python manage.py seed_demo_data` |
| Create an administrator | `docker compose exec backend python manage.py createsuperuser` |
| Apply migrations | `docker compose exec backend python manage.py migrate` |
| Create migrations after model changes | `docker compose exec backend python manage.py makemigrations` |
| Run the tests | `docker compose exec -e DJANGO_LOG_LEVEL=ERROR backend python manage.py test` |
| Regenerate `docs/openapi.yaml` | `docker compose exec backend python manage.py spectacular --validate --fail-on-warn --file docs/openapi.yaml` |
| Release expired booking holds | `docker compose exec backend python manage.py expire_bookings` |

**Migrations** run automatically when the container starts
(`docker/entrypoint.sh`). Set `RUN_MIGRATIONS=false` to turn this off.

**Demo data** (`apps/core/management/commands/seed_demo_data.py`) loads in two
steps, each only once:

1. **Core:** one account per role and the scenarios the READMEs refer to.
2. **Catalogue:** the event list lives in `_demo_catalogue.py`. It adds:
   - 3 more organizers (plus a rejected one), 20 more attendees, and a POS and
     a scanner account per organizer;
   - 25 more events;
   - sales generated with a fixed random seed, so every machine gets the same
     data: online sales, cash sales, failed and unpaid payments, check-ins and
     refunds;
   - approved, rejected and pending payouts.

In total: 31 events, about 150 bookings and 400 tickets. Everything goes through
the service layer, so stock, fees and the ledger stay consistent
(`apps/core/tests/test_seed.py`). The password for every account is
`Demo@12345`. The accounts are listed in the
[root README](../README.md#test-accounts).

| URL | |
|---|---|
| <http://localhost:8000/api/docs/> | Swagger UI |
| <http://localhost:8000/api/redoc/> | ReDoc |
| <http://localhost:8000/api/schema/> | OpenAPI YAML (also committed as [`docs/openapi.yaml`](docs/openapi.yaml)) |
| <http://localhost:8000/admin/> | Django admin |
| <http://localhost:8000/api/health/> | Health check, used by Docker |

### Environment variables

All settings come from the environment. See [`.env.example`](.env.example).

| Variable | Default | Purpose |
|---|---|---|
| `DJANGO_DEBUG` | `true` | `false` runs gunicorn and serves static files with WhiteNoise |
| `DJANGO_SECRET_KEY` | dev-only value | **Required** when `DJANGO_DEBUG=false` |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,backend` | |
| `DATABASE_URL` | empty | Hosted PostgreSQL (e.g. Neon), `postgresql://user:pass@host/db?sslmode=require`. Empty uses the `POSTGRES_*` settings below, which point at the Compose `db` container |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | set by Compose | The local PostgreSQL container |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | `http://localhost:5173` | Frontend origin |
| `JWT_ACCESS_MINUTES` / `JWT_REFRESH_DAYS` | `30` / `7` | Token lifetimes |
| `AUTH_THROTTLE_RATE` | `20/min` | Login and registration rate limit |
| `BOOKING_HOLD_MINUTES` | `15` | How long an unpaid booking holds its tickets |
| `EVENT_TIME_ZONE` | `Africa/Addis_Ababa` | Time zone printed on tickets and emails |
| `EMAIL_*`, `DEFAULT_FROM_EMAIL` | console backend | SMTP settings for notifications |

---

## 2. Architecture

```
Backend/
├── config/               settings (all from env vars), root URLs, WSGI/ASGI
├── docker/entrypoint.sh  migrate → collectstatic → start the server
├── docs/openapi.yaml     committed API schema
└── apps/
    ├── core/             base model, money helpers, error format, pagination,
    │                     health check, demo data, test helpers
    ├── accounts/         User (email login + role), OrganizerProfile, approval, JWT auth
    ├── events/           Event, TicketType, filters
    ├── staff/            point-of-sale and scanner accounts, event assignment
    ├── bookings/         Booking, BookingItem, Payment; online and POS sales, refunds
    ├── tickets/          Ticket, TicketCheckIn, QR codes, PDFs, validation
    ├── finance/          platform settings, ledger, payout accounts and requests
    └── dashboard/        role dashboards, event statistics, CSV reports
```

Every app uses the same layers:

| Layer | File | Job |
|---|---|---|
| Models | `models.py` | Schema and database constraints |
| Selectors | `selectors.py` | Read queries, including **which records each role may see** |
| Services | `services.py` | Business rules, transactions, row locks |
| API | `serializers.py`, `views.py`, `urls.py` | Input validation and HTTP; views stay thin |

Business rules live only in services, so the API, the demo loader and the
tests all use the same code. Services raise `ConflictError` (409),
`ForbiddenError` (403) or `NotFoundError` (404). The API turns these into one
consistent error format.

### Authentication and authorization

- **Login:** JWT (SimpleJWT). Login returns `access`, `refresh` and the user.
  Refresh tokens rotate, and logout revokes them. Passwords are hashed with
  PBKDF2 and checked by Django's password validators. Login and registration
  are rate-limited.
- **Roles:** `admin`, `organizer`, `attendee`, `pos`, `scanner`. A client can
  never choose its role:
  - each registration endpoint sets the role itself;
  - organizers create the POS and scanner accounts.
- **Organizer approval:** organizers register as `pending`. Until an admin
  approves them they cannot create events, staff accounts or payouts.
- **Two checks, both on the server:**
  1. **Role permissions** (`accounts/permissions.py`) decide who may call an
     endpoint at all. For example, only `pos` may record a cash sale.
  2. **Record filtering** (`*/selectors.py`) decides which rows a user sees:
     - attendees see their own bookings;
     - organizers see their own events;
     - POS accounts see their own sales;
     - scanners see their assigned events.

     Anything outside a user's scope returns **404**, so it doesn't even reveal
     that the record exists.
- **Revoking sessions:** a password change, a staff password reset or a
  deactivation revokes all of that user's refresh tokens. Inactive users are
  rejected on every request.

### Error format

Every error has the same shape:

```json
{"error": {"code": "insufficient_inventory", "message": "Only 2 'VIP' tickets are left.", "details": {"available": 2}}}
```

- Validation errors use the code `validation_error`, with field errors in
  `details`.
- The same format covers unknown `/api/` paths (`404 not_found`) and database
  conflicts (`409 conflict`).
- Unexpected failures return `500 server_error`. The traceback is logged but
  never sent to the client.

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
    User |o--o{ Payment : "records (cash)"
    Booking ||--o{ Ticket : issues
    BookingItem ||--o{ Ticket : "one per unit"
    Ticket ||--o| TicketCheckIn : "checked in once"
    ScannerAccount ||--o{ TicketCheckIn : records
    OrganizerProfile ||--o{ FinancialTransaction : ledger
    Booking ||--o{ FinancialTransaction : "sale + fee (+ reversal)"
    Payment |o--o{ FinancialTransaction : "settles"
    OrganizerProfile ||--o{ PayoutAccount : registers
    OrganizerProfile ||--o{ PayoutRequest : submits
    PayoutAccount ||--o{ PayoutRequest : receives
    PayoutRequest ||--o| FinancialTransaction : "debit on approval"
    User |o--o{ OrganizerProfile : "reviews (admin)"
    User |o--o{ PayoutRequest : "reviews (admin)"
    User |o--o{ PlatformSettings : "last updated by"
```

**How it fits together.** Each user has exactly one role. Organizers,
point-of-sale accounts and scanner accounts each have a one-to-one profile
linked to that user. An organizer owns events, and each event has ticket
types. A booking is one order for one event, sold either online to an
attendee or by a POS account. A booking is made up of items (a ticket type,
a quantity and the price at the time of purchase), payments (failed attempts
are kept) and tickets (one per admission). Every money movement for an
organizer is one row in the `FinancialTransaction` ledger.

| Model | Key fields and rules |
|---|---|
| `User` | Email login (unique, case-insensitive), `role` |
| `OrganizerProfile` | Business details; approval status `pending` / `approved` / `rejected`, reviewer, notes |
| `Event` | Title, description, category, venue, start/end, optional image, status `draft` / `published` / `cancelled`. Must end after it starts, and after its ticket sales close |
| `TicketType` | `price` (`Decimal(12,2)`), `quantity_total`, `quantity_sold`, `quantity_reserved`, sale window, `max_per_purchase`. **Check constraints:** price ≥ 0, counters ≥ 0, `sold + reserved ≤ total`. Name unique per event |
| `Booking` | `channel` `online` / `pos`, status `pending` / `confirmed` / `cancelled` / `expired` / `refunded`, `total_amount`, hold `expires_at`. Check: online bookings have a customer, POS bookings have a POS account |
| `BookingItem` | Ticket type, quantity, **`unit_price` copied at purchase time** |
| `Payment` | `method` `online` / `cash`, status, amount, failure reason. **Partial unique indexes:** at most one succeeded and one pending payment per booking |
| `Ticket` | Unique `ticket_number` (readable) and unique random `qr_token`; status `valid` / `used` / `cancelled` |
| `TicketCheckIn` | **One-to-one with ticket**, so a ticket can never be checked in twice |
| `PointOfSaleAccount`, `ScannerAccount` | One-to-one login user, owning organizer, assigned events (many-to-many) |
| `PlatformSettings` | Single row: fee %, fixed fee per ticket, minimum payout, currency |
| `FinancialTransaction` | **Append-only ledger**, signed from the organizer's view: `ticket_sale` (+), `platform_fee` (−), `payout` (−), `refund` (−), `fee_refund` (+). Unique per (booking, type) and per payout; a check constraint ties the sign to the type; updates and deletes are refused |
| `PayoutAccount` | Bank or mobile-money destination; one default per organizer |
| `PayoutRequest` | Amount, account, status `pending` / `approved` / `rejected` / `cancelled`, admin notes, reviewer |

**Design choices**

- **Balances are never stored.** An organizer's balance is `SUM(ledger.amount)`,
  so it can't drift out of sync. The only copied values are facts that must
  not change later: the unit price at purchase time, and the fee charged at
  sale time.
- **History is protected.** Foreign keys to sales and money records use
  `PROTECT`, so they can't be removed by deleting a related row. The only
  cascade is booking → booking items, and a booking with payments, tickets or
  ledger entries can't be deleted at all. "Reviewed by" links to admin users
  use `SET_NULL` (organizer review, platform settings) or `PROTECT` (payouts).
- **Money is `Decimal`** everywhere. Floats are rejected, and fees round
  half-up to cents.
- **Indexes** back the common queries:
  - events by `(status, start_at)` and `(organizer, status)`;
  - bookings by `(event, status)`, `(customer, created)`,
    `(point_of_sale, created)` and `(status, expires_at)`;
  - the ledger by `(organizer, type)` and `(organizer, created)`;
  - payouts by `(organizer, status)`.

---

## 4. Key flows and how correctness is protected

### Ticket inventory under concurrency

- Every sale runs in one database transaction.
- It locks rows with `SELECT … FOR UPDATE`, always in the same order:
  **event → its ticket types → booking → payment**. The fixed order rules out
  deadlocks.
- Locking the event means two sales for the same event run one after the
  other, and a sale can't slip in while the event is being cancelled.
- Stock is checked only **after** the locks are taken. The
  `sold + reserved ≤ total` check constraint is a final guard in the database.
- **Tested:** 12 simultaneous buyers (online and POS) compete for 5 tickets,
  and exactly 5 succeed (`bookings/tests/test_concurrency.py`).

### Online sale (simulated payment)

1. **`POST /api/bookings/`**, with `{event, items: [{ticket_type, quantity}]}`.
   - The client sends **no prices**.
   - The server checks that the event is published and hasn't ended, the sale
     window, `max_per_purchase` and stock.
   - It works out the total from the stored prices.
   - It **reserves** the tickets for `BOOKING_HOLD_MINUTES`.
2. **`POST /api/bookings/{id}/payments/`** opens a payment for the server's
   total. Calling it again returns the open payment instead of creating a
   second one.
3. **`POST /api/payments/{id}/simulate/`** with `{"outcome": "success" | "failure"}`.
   - **Success**, in one transaction: reserved stock becomes sold, the booking
     is `confirmed`, e-tickets are issued and ledger entries are written.
   - A payment is processed **exactly once**, guarded by a row lock, a status
     check and the unique index. A repeat gets `409 payment_already_processed`.
   - **Failure** keeps the booking pending, so the attendee can retry until
     the hold expires.

Paying after the hold has expired, or for a cancelled event, fails and releases
the stock.

### Point-of-sale sale

`POST /api/pos/sales/` works only for events assigned to that POS account. In
one transaction it:

- creates a `confirmed` booking with channel `pos`;
- records a `cash` payment against the POS user;
- issues the tickets;
- writes the ledger entries.

A cash sale can never be recorded as an online payment. The payment method is
set from the channel, and a check constraint enforces it.

### E-tickets and QR codes

- One ticket is created per admission, and only once the booking is confirmed.
- The QR code holds only the ticket's random 32-character `qr_token`. It
  contains no customer, event or payment data.
- Downloads:
  - `GET /api/tickets/{id}/` includes an SVG of the QR code;
  - `/qr/` returns it as a PNG;
  - `/download/` returns a printable PDF e-ticket.
- The PDF shows the event, venue, date and time, ticket type, ticket number,
  booking reference, holder, status and QR code.
- A whole booking downloads from `GET /api/bookings/{id}/tickets/download/`.

### Check-in

`POST /api/tickets/validate/ {code}` accepts the scanned token or a typed
ticket number. It checks, in order:

1. The ticket exists (otherwise 404).
2. Its event is assigned to this scanner (otherwise 403).
3. The ticket is not cancelled, its booking is confirmed, and the event is not
   cancelled.
4. The ticket has not been used.

The ticket row is locked during the check, so simultaneous scans run one after
another. One succeeds; the others get `409 ticket_already_used` with the
original check-in time. The one-to-one `TicketCheckIn` is the database
backstop. This is tested with 6 concurrent scans.

### Fees, balances and payouts

- **Each paid booking writes two ledger rows:**
  - `ticket_sale`: +gross;
  - `platform_fee`: −(gross × fee % + fixed fee × tickets), capped at the gross.
- **Balance** = sales − fees − approved payouts, which is `SUM(ledger)`.
- **Available balance** = balance − pending payout requests.
- **Requesting a payout** (`POST /api/organizer/payouts/`):
  - locks the organizer and recomputes the available balance;
  - refuses amounts above it (`insufficient_balance`) or below the platform
    minimum.

  Pending requests hold their amount, so the same money can't be requested
  twice, even concurrently (tested).
- **Approval** locks the request, requires it to be `pending`, and writes the
  single `payout` debit (unique per request).
- **Rejection, or the organizer cancelling**, writes nothing to the ledger, so
  the balance is unchanged.
- Processing a request twice returns `409 payout_already_processed`.

---

## 5. Optional features

### Refunds (simulated)

- **Who:** the event's organizer or an admin refunds a confirmed booking
  (online or cash) with `POST /api/bookings/{id}/refund/`.
- **In one transaction:**
  - the tickets are cancelled, so they fail validation;
  - the stock goes back on sale;
  - the payment and booking become `refunded`;
  - the ledger gets `refund` (−sale) and `fee_refund` (+fee), so a refunded
    booking nets to exactly zero.
- A booking with a used ticket can't be refunded. A second refund gets
  `409 booking_not_refundable` (tested with 4 concurrent refunds).
- **Cancelling an event** cancels its unpaid bookings and refunds every paid
  one in the same transaction.

### CSV reports

- `GET /api/reports/sales/` exports paid and refunded bookings, with gross,
  fee, refund and net figures taken from the ledger.
- `GET /api/reports/transactions/` exports ledger entries.
- Both take the same filters as the matching lists.
- Organizers get only their own data; admins get everything.
- Cells that start with `= + - @` are escaped, so the file can't inject
  spreadsheet formulas.

### Email notifications

- **Sent when:**
  - a booking is confirmed (the email lists ticket numbers, never QR tokens);
  - a booking is refunded;
  - an organizer is approved or rejected;
  - a payout is approved or rejected.
- **Only after the transaction commits.** A rolled-back operation never sends
  mail, and a mail failure never undoes the operation.
- **Where they go:** by default emails are printed to the logs
  (`docker compose logs backend`). Set the `EMAIL_*` variables to send them by
  SMTP.

---

## 6. API reference

Interactive docs: **<http://localhost:8000/api/docs/>**.

**Lists.** Every list is paginated (the CSV exports stream instead):

- `?page=` picks a page (`?page=last` works too); `?page_size=` sets its size
  (default 20, max 100).
- Most lists also take `?search=`, `?ordering=` and field filters.
- A page past the end returns `404 invalid_page` with `total_pages` in
  `details`.

```json
{"count": 57, "total_pages": 3, "page": 2, "page_size": 20,
 "next": "…?page=3", "previous": "…?page=1", "results": [ … ]}
```

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| **Auth** | | | |
| POST | `/api/auth/register/` | anyone | Register an attendee |
| POST | `/api/auth/register/organizer/` | anyone | Register an organizer (pending approval) |
| POST | `/api/auth/login/` | anyone | Get tokens and the user |
| POST | `/api/auth/refresh/` · `/logout/` | anyone · signed in | Rotate tokens · revoke a refresh token |
| GET/PATCH | `/api/auth/me/` | signed in | Current user, update profile |
| POST | `/api/auth/change-password/` | signed in | Change password (revokes other sessions) |
| **Events** | | | |
| GET | `/api/events/` | anyone | Published events: `search`, `category`, `date_from`, `date_to` (`mine`, `status` for organizers) |
| POST | `/api/events/` | approved organizer | Create an event (draft) |
| GET/PATCH | `/api/events/{id}/` | anyone / owner | Details with availability / update |
| POST | `/api/events/{id}/publish/` | owner | Publish (needs a ticket type) |
| POST | `/api/events/{id}/cancel/` | owner, admin | Cancel and refund paid bookings |
| GET | `/api/events/{id}/stats/` | owner, admin | Sales and attendance per ticket type |
| GET/POST | `/api/events/{id}/ticket-types/` | anyone / owner | List / create ticket types |
| GET/PATCH/DELETE | `/api/events/{id}/ticket-types/{tt}/` | anyone / owner | Read / update / delete if unsold |
| **Bookings and payments** | | | |
| GET/POST | `/api/bookings/` | filtered by role / attendee | List / create a booking |
| GET | `/api/bookings/{id}/` | filtered by role | Booking with items, payments, tickets |
| POST | `/api/bookings/{id}/payments/` | owning attendee | Start a simulated payment |
| POST | `/api/bookings/{id}/cancel/` | owning attendee | Cancel an unpaid booking |
| POST | `/api/bookings/{id}/refund/` | event owner, admin | Refund a paid booking |
| GET | `/api/bookings/{id}/tickets/download/` | filtered by role | All tickets of a booking as PDF |
| GET | `/api/payments/` | filtered by role | Payment history |
| POST | `/api/payments/{id}/simulate/` | owning attendee | Simulate the gateway result |
| **Point of sale** | | | |
| GET | `/api/pos/events/` | pos | Assigned events with ticket types |
| GET/POST | `/api/pos/sales/` | pos (own), organizer, admin / pos | List / record a cash sale |
| **Tickets and check-in** | | | |
| GET | `/api/tickets/` | filtered by role | Accessible e-tickets |
| GET | `/api/tickets/{id}/` · `/qr/` · `/download/` | filtered by role | Ticket · QR PNG · PDF |
| POST | `/api/tickets/validate/` | scanner | Validate and check in |
| GET | `/api/scanner/events/` | scanner | Assigned events |
| GET | `/api/check-ins/` | scanner, organizer, admin | Attendance records |
| **Organizer** | | | |
| GET/PATCH | `/api/organizer/profile/` | organizer | Organizer profile |
| CRUD | `/api/organizer/pos-accounts/` · `/scanner-accounts/` | approved organizer | Staff accounts and event assignment |
| CRUD | `/api/organizer/payout-accounts/` | approved organizer | Payout destinations |
| GET | `/api/organizer/balance/` · `/transactions/` | approved organizer | Balance · ledger entries |
| GET/POST | `/api/organizer/payouts/` | approved organizer | Payout history / submit a request |
| POST | `/api/organizer/payouts/{id}/cancel/` | approved organizer | Withdraw a pending request |
| **Admin** | | | |
| GET | `/api/admin/payouts/` | admin | All payout requests |
| POST | `/api/admin/payouts/{id}/approve/` · `/reject/` | admin | Review a payout |
| GET | `/api/admin/organizers/` | admin | Organizer applications |
| POST | `/api/admin/organizers/{id}/approve/` · `/reject/` | admin | Review an organizer |
| GET/PATCH | `/api/admin/users/` | admin | Users; activate or deactivate |
| GET | `/api/admin/transactions/` · `/organizer-balances/` | admin | Full ledger · every balance |
| GET/PATCH | `/api/admin/settings/` | admin | Platform fees and minimum payout |
| **Shared** | | | |
| GET | `/api/dashboard/` | signed in | Dashboard data for the user's role, incl. weekly sales (12 weeks) or daily check-ins (14 days) |
| GET | `/api/reports/sales/` · `/transactions/` | approved organizer, admin | CSV exports |

---

## 7. Tests

169 tests, run against **PostgreSQL**. The concurrency tests start real threads,
each with its own database connection.

| Brief §6 requirement | Test file (`apps/…`) |
|---|---|
| 1. Registration, authentication, permissions | `accounts/tests/test_auth.py` |
| 2. Organizer event ownership | `events/tests/test_events.py` |
| 3. Inventory and booking totals | `bookings/tests/test_online_sales.py`, `bookings/tests/test_concurrency.py` |
| 4. Online ticket sales | `bookings/tests/test_online_sales.py` |
| 5. Point-of-sale sales | `bookings/tests/test_pos_sales.py` |
| 6. Unauthorized access to bookings and tickets | `bookings/tests/test_access.py` |
| 7. Duplicate payment processing | `bookings/tests/test_online_sales.py` |
| 8. QR code generation | `tickets/tests/test_tickets.py` |
| 9. Duplicate check-in prevention | `tickets/tests/test_tickets.py` |
| 10. Organizer balance calculation | `finance/tests/test_balance.py` |
| 11–13. Payout validation, approval, rejection, duplicates | `finance/tests/test_payouts.py` |
| 14. Financial record consistency | `finance/tests/test_consistency.py` |
| Also covered | Refunds, dashboards, CSV reports, emails, pagination, health check, demo data |

---

## 8. Known limitations

- **Payments, refunds and payouts are simulated**, as the brief allows. Any
  attendee can trigger the gateway result for their own payment.
- Refunds cover a whole booking; single-ticket refunds aren't supported.
- **One currency** (ETB by default). Changing it relabels amounts; it doesn't
  convert them.
- Sales of the same event run one at a time because of the event lock. That
  is simple and safe at this scale. Very large on-sales would need per-ticket-type
  locks or atomic conditional updates.
- There is no background scheduler. Expired holds are released on the event's
  next sale or by `expire_bookings`, so until then they can show as reserved.
- Check-in isn't restricted to the event's date and time.
- After a password change, an access token that was already issued works
  until it expires (30 minutes by default). Refresh tokens are revoked
  immediately.
- Admins can view and cancel any event, but don't edit organizers' event
  content.
- Event images are stored on a Docker volume, not in object storage.
