# Admin role (Step 20)

SupplySphere has three roles: **buyer**, **supplier** and **admin**.

| Role | How the account is created | Who approves it | What it can do |
| --- | --- | --- | --- |
| Buyer | Self-registers (`/register`) or Google Sign-In | Supplier or admin (`/supplier/buyers` or `/admin`) | Sees wholesale prices and orders after approval |
| Supplier | Applies (`/register-supplier`) | Admin only (`/admin`) | Manages buyers, products, orders, invoices after approval |
| Admin | Seeded only — never self-registers | Already approved | Approves suppliers and buyers, sees all orders and products |

## Why the supplier is not the admin any more

Before Step 20 the supplier *was* the admin: the supplier approved
buyers and ran the whole store. That worked while there was exactly
one supplier (the seeded account). Once suppliers can apply for an
account themselves, somebody has to approve *them* — that is the
admin's job. The supplier still runs their own store (buyers,
products, orders, invoices); the admin runs the platform (suppliers,
buyers, orders, products).

## Admin account

- Email: `admin@supplysphere.local`
- Password: generated on the VPS, stored **only** in
  `/opt/supplysphere/.seed-credentials` (chmod 600) next to the
  supplier and buyer passwords. It is never in the repository and
  never printed in chat.
- Seeded by `server/src/seed/seed.js` when `SEED_ADMIN_PASSWORD` is
  set in the environment (`npm run seed`). Without that variable the
  seed skips the admin account with a warning, so older setups keep
  working.

## Admin login

- Login page (`/login`) has three tabs: Buyer Login, Supplier Login,
  Admin Login. `?tab=admin` pre-selects the admin tab; the header and
  footer link to it.
- The Admin tab is **email and password only** — there is no Google
  button. Google Sign-In always creates a buyer account, so offering
  it on the admin tab could never sign an admin in, and must never
  create one. (If a Google account is ever linked to an admin account,
  signing in with Google still redirects to `/admin` by role — the
  role comes from the server, never from the tab.)
- On success the admin lands on `/admin`.

## Supplier registration and approval

- Application form: `/register-supplier` (linked from the login page:
  "Want to sell as a supplier? Apply here"). Fields: name, business
  name, email, password, phone, address. Email OTP verification is
  enforced exactly like buyer registration when email is configured.
- The application creates a user with role `supplier`, status
  `pending`, businessType `office` (a supplier is a wholesale
  business; the form does not ask for a business type).
- A pending supplier can log in (Supplier tab) but sees only a
  "Supplier application pending" message. **Every** supplier route
  rejects a pending supplier server-side
  (`requireApprovedSupplier` in `server/src/middleware/auth.js`):
  `/api/admin/*`, product create/update/hide, order list and status
  changes, invoice issue/overdue, payment record/verify/reject, and
  the AI supplier jobs. A pending supplier cannot manage anything
  before approval.
- The admin approves or rejects from `/admin` (Suppliers section) or
  via `POST /api/admin/suppliers/:id/approve` /
  `POST /api/admin/suppliers/:id/reject`. Approval flips the status
  to `approved`; the supplier can then log in and use the supplier
  panel. Rejection flips it to `rejected`.

## Admin panel (`/admin`, admin only)

- **Stats cards:** suppliers waiting, total suppliers, buyers
  waiting, total buyers, total orders, total revenue, total products.
- **Supplier applications:** filter pending / approved / rejected /
  all, Approve / Reject buttons.
- **Buyers waiting for approval:** pending buyers with Approve /
  Reject. The admin uses the same endpoints as the supplier panel
  (`GET /api/admin/buyers`, `POST /api/admin/buyers/:id/approve|reject`).
- **Recent orders:** latest 10 orders with buyer, status and total.
- **Products:** full product list with price per pack and stock.

## Admin API (`/api/admin/*`)

All routes need a JWT. The router guard is
`authenticate + requireRole("supplier", "admin") +
requireApprovedSupplier`, so the admin and approved suppliers share
the supplier endpoints (dashboard, buyers, analytics, orders,
products), while the supplier-only endpoints below are admin-only.

| Method and path | Who | What |
| --- | --- | --- |
| `GET /api/admin/stats` | admin | Platform counts (see panel) |
| `GET /api/admin/suppliers?status=` | admin | Supplier list (default `pending`) |
| `POST /api/admin/suppliers/:id/approve` | admin | Approve a supplier |
| `POST /api/admin/suppliers/:id/reject` | admin | Reject a supplier |
| `GET /api/admin/buyers?status=` | supplier, admin | Buyer list |
| `POST /api/admin/buyers/:id/approve` | supplier, admin | Approve a buyer |
| `POST /api/admin/buyers/:id/reject` | supplier, admin | Reject a buyer |
| `GET /api/admin/dashboard` | supplier, admin | Supplier home counts |
| `GET /api/admin/analytics` | supplier, admin | Sales analytics |
| `GET /api/admin/orders` | supplier, admin | All orders, newest first |
| `GET /api/admin/products` | supplier, admin | All products, newest first |

## What the admin cannot do

- The admin cannot place orders or see wholesale prices as a buyer:
  the admin role has no buyer flow, and checkout requires an
  approved buyer account.
- The admin cannot create a second admin from the website: admin
  accounts are seeded only. (To add another admin, seed one more
  account with role `admin` directly in the database.)
- The admin cannot approve their own account — it is seeded already
  approved.
