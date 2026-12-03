# Banduru

Ticketing for comic and anime conventions — event discovery, tier selection, account-based checkout,
and printable ticket stubs, wrapped in a neo-brutalist comic-book print aesthetic.

## What's inside

**Public**

- **Conventions board** (`/`) — hero, marquee ticker, asymmetric event grid with live stock status.
- **Event detail** (`/events/:slug`) — full listing, per-tier stock badges, quantity steppers, sticky cart summary and mobile cart bar.
- **Shop** (`/shop`, `/products/:slug`) — published comics, merch and accessories with category filters, stock display and product detail pages.
- **Cart** (`/cart`) — editable ticket and product quantities in one in-memory cart.
- **Checkout** (`/checkout`) — currently unavailable until a live payment provider is configured; no orders or tickets are created.
- **Order confirmation** (`/order/:orderNumber`) — order status and printable ticket stubs for orders with verified payment.
- **Accounts** (`/signup`, `/login`, `/account`) — email verification, password reset, order history, and refund requests.

**Organizer console** (`/admin`, individual staff/admin accounts)

- **Events** (`/admin`) — list with capacity, sold and gross metrics; delete with confirmation.
- **Orders** (`/admin/orders`) — latest 100 orders with customer, status, tickets, payment method, totals, and refund-request review.
- **Products** (`/admin/products`) — create, edit, publish and manage stock, multiple image links, and uploaded images for products. The catalogue starts empty; no demo products are seeded.
- **Users** (`/admin/users`, admins only) — invite separate organizer accounts, grant/revoke admin privileges, and deactivate/reactivate accounts while preserving audit and order history.
- **Event & tier editor** (`/admin/events/new`, `/admin/events/:id`) — listing fields, schedule, accent, publish status, and full tier CRUD.
- **Sales overview** (`/admin/sales`) — allocated / sold / remaining / gross per tier, with sell-through bars.
- **Countdown** (`/admin/countdown`) — set a custom homepage countdown time or return to the next upcoming event.

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui · React Router · React Hook Form + Zod ·
Express API · PostgreSQL (`pg`) · Multer uploads · Vitest + Testing Library.

## Run locally

Use Node.js 20.19+ and install PostgreSQL, then create an empty `banduru` database. Copy
`.env.example` to `.env` and replace `YOUR_POSTGRES_PASSWORD` with the password configured for your
local PostgreSQL role (or use the username/password you created). Set `ADMIN_BOOTSTRAP_EMAIL` to
your organizer email, `ADMIN_PASSWORD` to a private initial admin password (at least 12 characters),
and `ADMIN_SESSION_SECRET` to at least 32 random characters.
The example values are placeholders. If your database password contains URL-reserved characters,
percent-encode them in `DATABASE_URL`. Keep these values server-side; they must never use a `VITE_`
prefix.
These migrations create a fresh database; they do not copy existing data from the old
Supabase-hosted database.

```bash
pnpm install
```

The SQL migrations in `server/migrations/` create the schema, order functions and product catalogue. The API automatically applies
pending migrations before it starts listening and records each one in `public.schema_migrations`.
The latest migration removes the preloaded catalogue fixtures, preserving any events tied to
historical orders as drafts. Historical orders marked paid by the removed simulated providers are
retained for audit but changed to `unverified`; their ticket codes and ticket emails are disabled.
You can still run `pnpm db:migrate` to apply them manually. If a migration fails, the API does not
start.

Then, in separate terminals:

```bash
pnpm dev:api
```

```bash
pnpm dev
```

Vite proxies `/api` and `/uploads` requests to the Express API on port 3001. To send account verification,
password-reset, and ticket emails, configure SMTP in the server `.env` along with the public
`SITE_URL`. For a free personal Gmail account, enable 2-Step Verification and create an App
Password; use `smtp.gmail.com`, port `465`, secure TLS, your Gmail address as `SMTP_USER`, the
16-character App Password as `SMTP_PASSWORD` (without spaces), and a permitted sender address in
`SMTP_FROM`. Example:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-gmail-address@gmail.com
SMTP_PASSWORD=your-16-character-app-password
SMTP_FROM=Banduru <your-gmail-address@gmail.com>
SITE_URL=http://localhost:5173
```

Do not use your regular Gmail password. Other authenticated SMTP providers can be used by changing
these settings. Gmail has daily sending limits, and some hosting providers block outbound SMTP
connections.

On the API’s first startup after the organizer-user migration, `ADMIN_BOOTSTRAP_EMAIL` and
`ADMIN_PASSWORD` create the initial administrator if the organizer table is empty. Later, admins
can invite staff from the Users tab; invitation links expire after 72 hours. Deactivation revokes
organizer sessions and retains account/order history. At least one active admin must remain.

For a production API process, provide the environment variables through the hosting platform,
then run `pnpm build:api` and `pnpm start:api`. Startup applies pending migrations before serving
requests. Confirm `DATABASE_URL` points to the intended PostgreSQL database and back up important
data before deploying migrations. The frontend host should proxy both `/api` and `/uploads` to this
server. Use a persistent writable volume for `uploads/`, or uploaded product images will be lost on redeploy.
The organizer event editor accepts up to eight convention image URLs; the first is used as the cover,
and the event gallery migration backfills existing hero images.

Generate a session signing secret with Node.js, then set the output as `ADMIN_SESSION_SECRET` in
`.env` (run it again for a different random value):

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

```bash
pnpm lint     # cross-platform typecheck + biome + rules + tailwind + production build
pnpm test     # vitest unit and component tests
```

Use any PostgreSQL 17+ database by changing `DATABASE_URL`; the API connects directly to
PostgreSQL and the browser never receives database credentials. Organizer login uses individual
email/password accounts with eight-hour HttpOnly, SameSite sessions stored server-side. Admin-only
account management is role-checked by the API; all other organizer API routes require an active
staff or admin session.

## Architecture

```
src/
  pages/            route screens (public, account, and admin)
  components/
    comic/          design primitives: buttons, stubs, badges, steppers, state panels
    events/         event card, stock badge
    layout/         site header/footer/layout, admin shell
  contexts/         CartContext (in-memory session cart)
  lib/              api client, inventory math, validation, formatting, constants
  hooks/            useAsync
server/
  app.ts            Express REST API for events, products, image uploads, checkout, admin, and order receipts
  account-routes.ts customer signup, login, verification, recovery, order history, and refund requests
  customer-auth.ts  password hashing, customer sessions, and authentication middleware
  email.ts          SMTP-backed account verification, password-reset, and ticket emails
  admin-auth.ts     organizer session cookies and initial administrator bootstrap
  db.ts             Server-only PostgreSQL connection pool
  migrate.ts        Transactional migration runner
  migrations/       PostgreSQL schema, functions and data-cleanup migrations
```

**Checkout status**

Event and product browsing and mixed-cart management are available, but checkout is intentionally
disabled until a live payment provider is integrated and payment confirmation is verified server-side.
The browser shows this status and preserves the cart; `POST /api/checkout` returns HTTP 503 without
creating an order, issuing tickets, changing ticket inventory, or decrementing product stock. The
database order function remains for the future verified payment flow, but the API does not call it.

## Data model

| Table           | Purpose                                                              |
| --------------- | -------------------------------------------------------------------- |
| `events`        | Convention listing, schedule, venue, timezone, accent, publish state |
| `ticket_tiers`  | Price, capacity and `sold` counter per tier                          |
| `products`      | Product catalogue, category, KES price, stock, ordered image URLs, publish state |
| `orders`        | Buyer, KES totals, order number, and legacy payment records           |
| `order_items`   | Quantity and unit price snapshot per tier                            |
| `tickets`       | One row per seat with a globally unique alphanumeric code            |
| `site_settings` | Optional custom homepage countdown target                           |
| `customer_accounts` | Verified customer identity and scrypt password hash              |
| `customer_sessions` | Hashed, expiring customer session tokens                          |
| `account_tokens` | Expiring email-verification and password-reset tokens               |
| `refund_requests` | Customer refund requests and organizer review status/notes           |
| `organizer_users` | Separate organizer/staff identities, roles, and active status        |
| `organizer_sessions` | Hashed, expiring organizer sessions                              |
| `organizer_invites` | Single-use, expiring organizer setup links                          |

The homepage countdown defaults to the earliest upcoming published event. The organizer Countdown
page can override it with a custom date and time (stored as an absolute timestamp from the
organizer's local timezone); “Use next event” clears the override.

The customer-account migration is applied automatically at API startup like the other SQL
migrations. A successful account-email verification also associates older guest orders with that
verified email address.

The database is not exposed to browsers. Public event reads, order lookups, and all writes go
through the Express API using the server-only `DATABASE_URL`. Organizer sessions are individual,
server-backed, and use HttpOnly cookies; only administrators can manage organizer users. Use HTTPS
in production so session cookies are Secure.

## Business rules

- **Atomic inventory** — `create_order` locks tier rows with `FOR UPDATE`, so concurrent checkouts
  cannot oversell. A failed check rolls the whole transaction back.
- **Non-negative stock** — `sold` is clamped by the transaction and never exceeds `capacity`.
- **Capacity floor** — the admin function rejects any capacity below the tier's current `sold`.
- **Unique codes** — every ticket gets a `TKT-XXXXXXXXXXXX` code generated server-side with a unique
  constraint.
- **KES amounts** — prices use integer minor units (100 units per KSh); prices converted from USD
  using KSh 130 per USD are rounded to whole shillings.
- **Limits** — 10 tickets per tier, 20 per order, KSh 300 booking fee per order.
- **Product cart** — product quantities are capped at 10 per product; only ticket-containing carts receive the KSh 300 booking fee. Product stock is not decremented until a verified checkout flow is implemented.
- **Product images** — organizers can mix HTTP(S) image links with up to 8 uploaded JPEG, PNG, WebP or GIF images (5 MB each). Uploaded images are stored under `uploads/products/`; the hosting server must preserve this directory across restarts and deployments, and it should be included in backups.
- **Account requirement** — checkout and order receipts require a verified customer session;
  customer order history is scoped to the signed-in account. New checkout is disabled until a live
  payment provider is configured.
- **Organizer access** — staff and administrators use accounts separate from customers. Admins can
  invite users and change roles; deactivation immediately revokes organizer sessions. The final
  active administrator cannot be demoted or deactivated.
- **Refund workflow** — customers may submit one refund request per paid order. Organizers can
  approve or reject pending requests and mark approved requests complete after manual processing.
  Historical payment records were created before live payment processing was enabled; they do not
  prove a provider-confirmed charge.

The `20261126095300_convert_usd_to_kes.sql` migration converts existing tier prices, historical
order totals and item snapshots from USD to KES at KSh 130 per USD. Ticket prices are rounded to
the nearest whole shilling, and the USD 2 booking fee becomes KSh 300. Apply migrations only after
backing up a database with real orders.

## Tests

`pnpm test` covers inventory math (remaining, stock states, purchase caps, reconciliation), mixed
ticket/product cart behaviour and fees, event/tier validation, formatters, ticket email, product
catalogue API validation, API route validation, and customer-session protection.

## Assumptions

- Customer accounts, email verification, password recovery, order history, and review-only refund requests are implemented.
- Organizer access is verified by the API using the server-side session described below.
- Checkout is unavailable until a live payment provider and verified payment callback are integrated.
- Products support one stock count and multiple image URLs or uploaded images per item; product variants, shipping, and fulfillment are not implemented.
- Uploaded images use local server disk storage. For production, use a host with a persistent writable volume mounted at the project `uploads/` directory; ephemeral server filesystems will lose images on redeploy.
- Times are stored as `timestamptz` and rendered in each event's timezone.
- The cart is intentionally in-memory and is not persisted between browser sessions.
