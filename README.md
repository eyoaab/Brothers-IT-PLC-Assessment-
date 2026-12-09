# Brothers IT PLC — Ticket Sales and Event Booking

A multi-organizer ticketing platform. Organizers sell tickets online and through
box-office (point-of-sale) accounts. Every ticket carries a QR code that scanner
accounts validate at the gate. An administrator approves organizers and payouts.

**Stack:** Django 5.2 + Django REST Framework · PostgreSQL 17 · React 19 +
TypeScript + Tailwind CSS · Docker Compose

**Live demo:** frontend <https://brotherstest.vercel.app> · API docs
<https://brothers-it-plc-assessment.onrender.com/api/docs/> (free hosting: the
first request after a quiet period can take up to a minute while the API wakes up).

> You only need **Docker**. PostgreSQL, Django and Node.js all run in containers.
> A hosted PostgreSQL such as [Neon](https://neon.tech) is optional (set
> `DATABASE_URL`).

---

## Quick start

Repository: <https://github.com/eyoaab/Brothers-IT-PLC-Assessment->

```sh
# 1. Clone
git clone https://github.com/eyoaab/Brothers-IT-PLC-Assessment-
cd Brothers-IT-PLC-Assessment-

# 2. Configure environment (optional: the defaults work as they are)
cp Backend/.env.example Backend/.env

# 3. Start PostgreSQL, the API and the frontend (migrations run automatically)
docker compose up --build

# 4. In a second terminal, load the demo data
docker compose exec backend python manage.py seed_demo_data
```

| Open | URL |
|---|---|
| **Frontend** | <http://localhost:5173> |
| **API docs (Swagger)** | <http://localhost:8000/api/docs/> |
| API docs (ReDoc) | <http://localhost:8000/api/redoc/> |
| API root | <http://localhost:8000/api/> |
| Django admin | <http://localhost:8000/admin/> |

## Test accounts

Every demo account uses the password **`Demo@12345`**.

The demo data holds **31 events** (26 on sale, plus drafts and a cancelled one)
from 5 organizers, about **150 bookings** and **400 tickets**. That covers online
and cash sales, failed and unpaid payments, check-ins, refunds and payouts in
every state.

| Role | Email | What the demo data gives it |
|---|---|---|
| Administrator | `admin@demo.test` | Everything: a pending organizer to approve and pending payouts to review |
| Organizer | `organizer@demo.test` | *Addis Live Events*: 10 events, online and cash sales, staff accounts, payouts |
| Other organizers | `organizer2@demo.test` … `organizer5@demo.test` | Tech, arts, sports and conference organizers, each with its own events, sales and payouts. Use them to check that organizers can't see each other's data |
| Organizer (pending) | `pending.organizer@demo.test` | Can sign in, but can't sell until an admin approves them |
| Organizer (rejected) | `rejected.organizer@demo.test` | Rejected by the admin, with a note |
| Attendee | `attendee@demo.test` | A paid booking with e-tickets (one already checked in), a failed payment |
| Attendee (second) | `attendee2@demo.test` | An unpaid booking (its hold expires after 15 minutes) and a refunded one (cancelled event) |
| More attendees | `attendee3@demo.test` … `attendee22@demo.test` | Bookings spread across all events |
| Point of sale | `pos@demo.test` (`pos2` … `pos5` for the other organizers) | Assigned to all of its organizer's events |
| Scanner | `scanner@demo.test` (`scanner2` … `scanner5`) | Assigned to all of its organizer's events |

To create your own administrator:
`docker compose exec backend python manage.py createsuperuser`

## A five-minute tour

1. **Attendee:** browse events, open *Ethio-Jazz Night*, pick tickets, then
   pay. The payment is simulated, so you choose success or failure. Then open
   **My tickets** to see the QR code and download the PDF.
2. **Point of sale:** sell tickets for cash. The receipt lists the new e-tickets.
3. **Scanner:** paste a ticket number or QR code from step 1 to admit the
   holder. Scan it again and it is refused as *already used*.
4. **Organizer:** the dashboard shows sales, fees and balance. From here you
   can request a payout, manage events and ticket types, and create staff
   accounts.
5. **Administrator:** approve or reject the payout. The organizer's balance
   changes only on approval. You can also approve the pending organizer and
   change platform fees.

## Demo data

```sh
docker compose exec backend python manage.py seed_demo_data
```

- **What it loads:** every test account above, 31 events, about 150 bookings
  and 400 tickets, plus check-ins, refunds and payouts. It all goes through
  the real business rules, so stock, fees and balances add up.
- **Running it again is safe:** it only adds whatever is missing and never
  creates duplicates.
- **Timing:** on a remote database such as Neon it takes a few minutes,
  because every query crosses the network. Locally it takes seconds.
- **Starting over:** `docker compose down -v` deletes the local database
  volume; `docker compose up` then migrates a fresh one, and you run the
  command again. (On Neon: delete the database or create a new branch.)

## Run the tests

```sh
docker compose exec -e DJANGO_LOG_LEVEL=ERROR backend python manage.py test   # 169 tests
docker compose exec frontend npm run test -- --run                            # 61 tests
```

The backend tests run against **PostgreSQL**. The concurrency tests use real
parallel database connections: 12 buyers competing for 5 tickets, duplicate
check-ins, and duplicate payouts and refunds.

## Useful commands

| Task | Command |
|---|---|
| Apply migrations by hand | `docker compose exec backend python manage.py migrate` |
| Follow the logs (emails are printed here) | `docker compose logs -f backend` |
| Stop the stack | `docker compose down` |
| Load demo data | `docker compose exec backend python manage.py seed_demo_data` |
| Run only the API and database | `cd Backend && docker compose up --build` |

## Repository layout

```
.
├── docker-compose.yml   full stack: db + backend + frontend
├── Backend/             Django REST API (OpenAPI file in docs/openapi.yaml)
└── Front End/           React + TypeScript single-page app
```

## Where each requirement lives

| Brief section | Where to look |
|---|---|
| Roles and permissions (§2, §3.1) | Enforced in the backend: role checks per endpoint and per-user record filtering. See [Backend → Authorization](Backend/README.md#authentication-and-authorization) |
| Events, ticket types, sales, e-tickets, check-in (§3.2–3.7) | [Backend → Key flows](Backend/README.md#4-key-flows-and-how-correctness-is-protected) |
| Fees, balances, payouts, reports (§3.8–3.9) | [Backend → Fees, balances and payouts](Backend/README.md#fees-balances-and-payouts) |
| Database design (§4.3) | [Backend → Database design](Backend/README.md#3-database-design) |
| Frontend (§4.2) | [Front End README](Front%20End/README.md) |
| API (§5) | Swagger UI, plus the [API reference](Backend/README.md#6-api-reference) |
| Tests (§6) | [Backend tests](Backend/README.md#7-tests) · [Frontend tests](Front%20End/README.md#tests) |

**Optional features also built:** ticket holds that expire after 15 minutes,
simulated refunds, email notifications, camera QR scanning, and CSV exports of
sales and ledger entries.

## Known limitations

- Payments, refunds and payouts are simulated, as the brief allows. There is
  no real gateway or bank.
- One currency (ETB).
- Expired holds are released when the next sale for that event starts (or with
  `manage.py expire_bookings`), not by a background scheduler.
- Camera scanning needs a browser with `BarcodeDetector` (Chrome, Edge,
  Android). In other browsers you type or paste the code.

Full lists: [Backend](Backend/README.md#8-known-limitations) ·
[Front End](Front%20End/README.md#known-limitations).
