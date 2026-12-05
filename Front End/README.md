# Front End

React + TypeScript single-page app for the ticketing platform. It only talks to
the Django API in [`../Backend`](../Backend/README.md).

**Stack:** React 19 · TypeScript (strict, no `any`) · Vite · Tailwind CSS v4 ·
TanStack Query · React Router · React Hook Form + Zod · Vitest + React Testing Library

---

## Running

The usual way is the full stack from the repository root:

```sh
docker compose up --build        # then open http://localhost:5173
```

Demo accounts and data are described in the
[root README](../README.md#test-accounts). The sign-in page has one-click demo
buttons for each role.

To run it without Docker (Node.js 22.12+, with the API on port 8000):

```sh
npm install
npm run dev
```

`VITE_API_BASE_URL` sets the API address (default `http://localhost:8000/api`).

## Screens by role

| Role | What they can do |
|---|---|
| Visitor | Browse events (search, category, dates), open event details, sign in, register as attendee or organizer |
| Attendee | Book tickets, pay (simulated) within the hold countdown, see bookings and payments, open e-tickets with QR code, download PDF |
| Organizer | Dashboard. Create, edit, publish and cancel events. Ticket types. Sales with refunds and CSV. POS and scanner accounts. Balance and ledger. Payout accounts and requests |
| Point of sale | Sell tickets for assigned events for cash, get a receipt with the new e-tickets, see own sales |
| Scanner | Scan with the camera or type a code; see a clear *admit* or *refuse* result and the check-in history |
| Admin | Platform dashboard, organizer approval, users, payout review, platform finance, fee settings |

Every screen handles loading, empty, error and success states. All lists are
paginated, and their page and filters live in the URL, so reload and the back
button work.

## The server is the source of truth

- **Prices:** a booking sends only ticket type ids and quantities. The total
  shown before checkout is labelled an estimate; after that the server's total
  is shown.
- **Availability, payment status, balances and ticket validity:** these always
  come from the API. Each screen refetches after a change.
- **Refusals:** every refusal from the API (sold out, hold expired, already
  checked in, insufficient balance, …) is shown with the server's message.
- **Money:** amounts arrive as decimal strings and are formatted without
  floating-point arithmetic.
- **Permissions:** route guards only hide screens a role can't use. The
  backend enforces every permission.

## Structure

```
src/
  api/         typed API client (token refresh, error handling, downloads), one file per domain
               schema.d.ts is generated from Backend/docs/openapi.yaml
  auth/        session, role guards, navigation per role
  components/  ui/ shared building blocks · layout/ app and public shells
  features/    one folder per area: events, bookings, tickets, pos, scanner,
               organizer, finance, admin, dashboard, profile
  hooks/ lib/  URL-synced list state, formatting of money and dates
  app/         routes and providers
  test/        API mock, fixtures, render helper
```

**Sessions:** the access token is kept in memory and the refresh token in
`localStorage`. When a request gets a 401, the app refreshes the token once
and retries; if the refresh fails, the user is signed out.

**Role access:** `src/auth/access.ts` lists which roles may open each screen.
The route guards read it, and so does sign-in: every role lands on its
dashboard (`/app`). The page someone was sent away from is reopened only if the
account that signs in may open it, so an attendee never lands on an admin page.

**Design:**

- **Look:** a developer-tool style. Visitors' landing pages (events, event
  details, sign-in, registration) use a slim top navigation bar. Once signed in,
  pages have a sidebar with the role's screens; it collapses to an icon rail
  (remembered between visits) and becomes a slide-in drawer on phones. The top
  bar holds the account drop-down menu. Cards are flat on neutral grey layers, with an
  orange brand accent, and teal, amber and red for good, warning and bad states.
  Dark mode is near-black. Tables use striped rows, tabs are pills, and statuses
  show as coloured text. Type is the system UI font at 14px.
- **Tokens:** all colours are semantic tokens in `src/index.css`:
  - page and text: `canvas`, `surface`, `ink`, `dim`, `line`;
  - stat and chart cards: `panel`, `panel-fg`, `panel-dim`, `highlight` (orange);
  - charts: `chart-1` … `chart-3`;
  - status: `success`, `warning`, `danger`.

  This keeps the light and dark themes in sync.
- **Components:** pages are built from the shared pieces in
  `src/components/ui`: `Stat` tiles, `Panel`, `Banner`, `Card`, `Table`, and
  the SVG `AreaChart` and `Sparkline` (no chart library).
- **Dashboards:** each role's dashboard has the same layout. The top row holds
  a sales chart, stat tiles and a figures panel. Below it are a recent-activity
  list, a call-out banner and an upcoming-events schedule. The weekly sales
  and daily check-in figures come from `/api/dashboard/`.

## Tests

```sh
npm run test -- --run     # or: docker compose exec frontend npm run test -- --run
npm run typecheck
npm run lint
npm run build
```

60 tests. The API is mocked at the `fetch` level, so they exercise the real
client code.

| Brief §6 requirement | Test file |
|---|---|
| Event browsing and ticket selection | `features/events/events.test.tsx` |
| Online booking and payment | `features/bookings/checkout.test.tsx` |
| Point-of-sale sales | `features/pos/pos.test.tsx` |
| Ticket validation results | `features/scanner/scanner.test.tsx` (valid, used, not found, wrong event, cancelled) |
| Payout request submission | `features/finance/payouts.test.tsx` |
| API error handling | `api/client.test.ts` (error format, network failure, token refresh) |
| Also covered | Sign-in and role guards, pagination, money formatting, theme |

After a backend API change, run `npm run generate:api` to regenerate the types.

## Known limitations

- Payments are simulated by the backend; there is no real payment provider.
- Camera scanning needs `BarcodeDetector` (Chrome, Edge, Android). Other
  browsers fall back to typing or pasting the code.
- The refresh token is kept in `localStorage` for simplicity. In production an
  httpOnly cookie would be safer.
