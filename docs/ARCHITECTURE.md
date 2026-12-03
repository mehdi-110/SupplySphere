# SupplySphere — Architecture

## Stack

MERN: MongoDB, Express.js, React, Node.js.

| Layer | Technology | Notes |
| --- | --- | --- |
| Frontend | React (Vite) | Buyer and supplier screens |
| Backend | Node.js + Express.js | REST API, auth and permissions |
| Database | MongoDB + Mongoose | Accounts, products, prices, orders |
| Auth | JWT + bcrypt, Google Sign-In, email OTP | Roles: buyer, supplier; see docs/AUTH.md and docs/GOOGLE_AUTH.md |
| Support chat | Chatwoot, self-hosted on Docker | No paid plan or API key |
| AI | Ollama, self-hosted | No paid AI API |
| WhatsApp | whatsapp-web.js | Unofficial, free |
| Reverse proxy | Nginx | Serves ss.labthrust.com |
| HTTPS | Let's Encrypt (Certbot) | Free SSL |
| Container runtime | Docker + Docker Compose | MongoDB, app, Chatwoot, Ollama |

No paid APIs are used anywhere.

## Repository layout

```text
client/                 # React frontend (Vite)
  src/
    App.jsx             # (Step 2+)
server/                 # Express.js backend
  src/
    server.js           # (Step 2+)
    models/             # Mongoose models (Step 2)
    routes/             # API routes (Step 2+)
    services/           # AI, WhatsApp and automation (Step 5)
    middleware/         # auth, error handling (Step 2+)
docs/                   # Feature, architecture and setup docs
nginx/                  # Nginx server block for ss.labthrust.com
docker-compose.yml      # Local / VPS service skeleton
```

## MongoDB collections

### users

Business buyers and supplier staff.

- `name`, `businessName`, `businessType` (retailer, school, office),
  `email` (unique), `passwordHash` (null for Google-only accounts),
  `phone`, `address`
- `googleId` (Google account id, Step 15), `emailVerified` (Step 15)
- `role`: `buyer` or `supplier`
- `status`: `pending`, `approved` or `rejected` — buyers can only see
  wholesale prices and order after `approved`
- `createdAt`, `updatedAt`

### otpcodes

Email verification codes (Step 15). `email`, `purpose` (`signup` or
`reset`), `codeHash` (SHA-256 of the 6-digit code — the plain code is
never stored), `expiresAt` (10 minutes, TTL index), `attempts` (max 5),
`verified`, `verifiedAt`.

### products

- `name`, `category` (schoolbooks, exercise books, notebooks, writing
  materials, paper, filing, art materials), `description`
- `packSize`, `pricePerPack`, `stock`, `moq` (minimum order quantity)
- `isActive` (listed or hidden)
- `createdAt`, `updatedAt`

### orders

- `buyer` (reference to users), `items`: array of
  `{ product, qtyPacks, pricePerPack, lineTotal }`
- `subtotal`, `bulkDiscount`, `total`
- `status`: `pending`, `confirmed`, `packed`, `shipped`,
  `delivered`, `cancelled`
- `paymentStatus`: `unpaid`, `paid` or `partial`
- `sourceOrder` (the order a repeat order was copied from, or null)
- `shippingAddress`, `createdAt`, `updatedAt`

### invoices

- `order` (reference to orders), `buyer`, `invoiceNumber` (unique),
  `amount`, `status`: `issued`, `paid` or `overdue`
- `issuedAt`, `dueAt`, `paidAt`

### payments

- `order` and `invoice` (references), `buyer`, `amount`, `method`,
  `reference`, `status`, `paidAt`, `recordedBy` (supplier), `recordedAt`

## Roles and permissions

- **Buyer (business account):** registers, waits for approval, views
  wholesale prices, places orders, tracks orders, views invoices and
  payment status, copies a past order.
- **Supplier (admin):** approves buyers, updates stock and prices,
  processes orders, issues invoices, records payments, views analytics.
- Unapproved buyers cannot see wholesale prices or place orders.
- All write API routes require a valid JWT; supplier routes additionally
  require the supplier role.

## API overview (planned)

```text
POST   /api/auth/register     Register a business account
POST   /api/auth/login        Login, returns JWT
POST   /api/auth/google       Google Sign-In (ID token verified server-side)
POST   /api/auth/send-otp     Email a 6-digit code (signup or reset)
POST   /api/auth/verify-otp   Verify a 6-digit code
POST   /api/auth/reset-password  Reset password after a verified OTP
GET    /api/products          List catalogue (wholesale prices after approval)
GET    /api/products/:id      One product
POST   /api/orders            Create an order (buyer, approved only)
GET    /api/orders            Buyer's own orders / supplier sees all
GET    /api/orders/:id        One order with tracking timeline
POST   /api/orders/:id/repeat Copy a past order at current prices
GET    /api/invoices          Invoices for the buyer / all for supplier
GET    /api/invoices/:id      One invoice
POST   /api/payments          Record a payment (supplier only)
GET    /api/admin/dashboard   Counts, low stock and recent orders (supplier only)
GET    /api/admin/buyers      Buyers by status, default pending (supplier only)
POST   /api/admin/buyers/:id/approve  Approve a buyer (supplier only)
POST   /api/admin/buyers/:id/reject   Reject a buyer (supplier only)
GET    /api/admin/analytics   Sales analytics (supplier only)
GET    /api/ai/status         Ollama + WhatsApp availability
POST   /api/ai/chat           Chat with the support assistant (public, rate-limited)
GET    /api/ai/recommendations  Product recommendations (approved buyer only)
GET    /api/ai/reorder-suggestions  Low-stock reorder suggestions (supplier only)
POST   /api/ai/invoice-reminders/run  Mark overdue invoices, list reminders (supplier only)
```

Exact routes and validation are defined in Step 2 with the models and auth.
Implemented in Step 2: auth, products, orders (including repeat),
invoices and payments routes. Implemented in Step 4: the admin routes
above, plus the supplier dashboard pages in the React frontend
(/supplier, /supplier/buyers, /supplier/products, /supplier/orders,
/supplier/invoices, /supplier/analytics, /supplier/scan). The scan page
uses the camera BarcodeDetector API when the browser provides it and
falls back to typing a product ID or name; products have no separate
barcode field yet, so a scanned code is a product ID.

## AI and chat services

- **Ollama** runs as its own container on the VPS. The backend calls
  the local Ollama HTTP API for chatbot replies and product
  recommendations. No external AI API key is needed.
- **Chatwoot** runs as its own Docker Compose stack (`chatwoot/`),
  self-hosted, free Community Edition. The React site loads the
  Chatwoot widget (bubble hidden); the custom chat widget answers
  first (Ollama) and hands over to the Chatwoot inbox, where supplier
  staff reply as humans. See `docs/AI.md`.
- **whatsapp-web.js** runs as a small Node service. It sends order
  confirmation, dispatch and delivery messages. It logs in by scanning a
  QR code once, from a separate test number.

Implemented in Step 5 (`server/src/services/`): `ollama.js` (local
Ollama client, fails soft), `chatbot.js` (rule-based answers from the
database first, Ollama free text second, human handover), 
`recommendations.js` (local ranking from past orders, buyer type and
season), `invoiceAutomation.js` (auto-invoice on order confirm, 
overdue marking, reminder lists) and `autoReorder.js` (low-stock
suggestions from 30 days of sales). `whatsapp.js` wraps
whatsapp-web.js and only starts when `WHATSAPP_ENABLED=true`.
See `docs/AI.md` and `docs/WHATSAPP.md`.

## Deployment plan

- Target domain: `ss.labthrust.com` (subdomain of `labthrust.com`)
- Server: VPS, Ubuntu 24.04.5 LTS, 16 vCPUs, 62 GiB RAM, 45 GiB disk
  (29 GiB free at time of writing), host `instance-20261111-0143`
- DNS: A record `ss` -> VPS IP in Cloudflare, DNS-only (grey cloud)
  while setting up, so Let's Encrypt can verify the domain
- Nginx reverse proxy: `ss.labthrust.com` -> frontend on one port and
  `/api` -> backend on another port (see `nginx/ss.labthrust.com.conf`)
- HTTPS: Let's Encrypt via Certbot, free
- Services via Docker Compose: MongoDB, backend, frontend, Ollama
  (see `docker-compose.yml`); Chatwoot in its own compose file
  (`chatwoot/docker-compose.chatwoot.yml`, Step 11)
- Estimated disk use: roughly 6–10 GiB for the app, MongoDB, Chatwoot
  and a small Ollama model. Use a small Ollama model (for example a 3B
  model, about 2 GiB). Do not pull a 70B-class model on this disk.
- Nothing in this step is deployed to the VPS. Step 1 is the repository
  structure, docs and deployment skeleton only.

## Automation — n8n, Brevo, WhatsApp (Step 19)

- n8n (`n8nio/n8n:1.120.4`) runs in its own compose stack
  (`n8n/docker-compose.n8n.yml`, `127.0.0.1:5678`, own volume),
  behind Nginx at `https://n8n.labthrust.com`. First visit creates
  the owner account; no preset password.
- Brevo is the first email provider (`smtp-relay.brevo.com:587`,
  `BREVO_SMTP_USER`/`BREVO_SMTP_KEY`); Gmail SMTP is the fallback
  (`services/email.js`, `getEmailProvider()`).
- The server emits webhook events (`services/n8n.js`):
  `order.created` / `order.status_changed` on order create and
  status change, `invoice.reminders` from
  `POST /api/ai/invoice-reminders/run?send=true`, and `stock.low`
  from `POST /api/ai/low-stock-alert/run`. Each workflow has its
  own webhook URL env var; an empty URL disables that workflow.
- WhatsApp via n8n: `POST /api/ai/whatsapp/send` with header
  `x-n8n-secret` (shared secret `N8N_SHARED_SECRET`); the server
  calls `whatsapp.sendMessage()`. The endpoint is closed (503)
  while the secret is not set.
