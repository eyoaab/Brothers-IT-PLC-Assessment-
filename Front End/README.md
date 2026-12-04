# Front End

React + TypeScript single-page app for the Brothers IT PLC ticket sales and
event booking platform. It talks only to the Django API in `../Backend`.

## Stack

- React 19 and TypeScript (strict, `noUncheckedIndexedAccess`, no `any`), built with Vite
- Tailwind CSS v4: a minimal zinc palette, responsive from 360 px phones up
- React Router (lazy-loaded screen per route)
- TanStack Query for server state (loading, error and retry states on every screen)
- React Hook Form + Zod for forms; server validation errors are mapped onto fields
- Vitest + React Testing Library

## Run

With the whole stack, from the repository root: `docker compose up --build`,
then open <http://localhost:5173>. Load demo data with
`docker compose exec backend python manage.py seed_demo_data`; every demo
account uses the password `Demo@12345`, and the login page has one-click demo
buttons.

Locally (Node.js 22.12+), with the API running on port 8000:

```sh
npm install
npm run dev
```

`VITE_API_BASE_URL` sets the API root (default `http://localhost:8000/api`).

## Screens by role

| Role | Screens |
|---|---|
| Visitor | Event listing (search, category, date range, pagination), event detail with ticket selection, sign in, register (attendee or organizer) |
| Attendee | Dashboard, checkout with hold countdown and simulated payment, bookings, e-tickets with QR code and PDF download |
| Organizer | Dashboard, events (create/edit with image, ticket types, publish, cancel with automatic refunds), sales with CSV export and refunds, POS and scanner staff accounts, financial report (balance, ledger, CSV), payout accounts and payout requests |
| Point of sale | Sell tickets for assigned events (cash), receipt with tickets, sales history |
| Scanner | Scan by camera (where the browser supports `BarcodeDetector`) or typed code, clear admit/refuse result, check-in history |
| Admin | Platform dashboard, organizer approval, users, payout review, platform finance, platform settings |

## Structure

```
src/
  api/          typed client: token refresh, error envelope, downloads, endpoints per domain
    schema.d.ts generated from Backend/docs/openapi.yaml (npm run generate:api)
  auth/         session provider, role guard, per-role navigation
  components/   ui/ (reusable building blocks) and layout/
  features/     one folder per domain: events, orders, bookings, tickets, pos,
                scanner, organizer, finance, admin, dashboard, profile
  hooks/ lib/   URL-synced list params, debouncing, money/date formatting
  app/          routes, providers, query client
  test/         fetch mock, fixtures, renderApp helper
```

## The server is the source of truth

The UI never decides prices, availability, payment status, balances or ticket
validity. Bookings send only ticket type ids and quantities; totals shown
before checkout are labelled as estimates (computed in integer cents) and the
server's figure is shown afterwards. Money arrives as decimal strings and is
formatted without floating point. Every refusal from the API (sold out, hold
expired, already checked in, insufficient balance …) is shown with the
server's message.

Tokens: the access token lives in memory, the refresh token in
`localStorage`. A 401 triggers one shared refresh (refresh tokens rotate) and
a retry; a failed refresh signs the user out.

## Checks

```sh
npm run typecheck
npm run lint
npm run test -- --run      # or: docker compose exec frontend npm run test -- --run
npm run build
npm run generate:api       # after backend API changes
```

The tests cover event browsing and filters, ticket selection limits, booking
creation (no prices sent), payment success and failure, POS sales, scanner
results (valid, already used, not found, wrong event, cancelled), payout
submission and refusal, auth and role guards, and API error handling
(error envelope, network failure, token refresh).

## Known limitations

- Payments are simulated by the backend; there is no real payment provider.
- Camera scanning needs `BarcodeDetector` (Chrome, Edge, Android); other
  browsers fall back to typing or pasting the ticket code.
- The refresh token in `localStorage` is a pragmatic choice for this
  assessment; an httpOnly cookie would be stronger in production.
