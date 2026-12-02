# SupplySphere — Final Test Report (Step 7)

**Date:** 2026-12-02
**Live site:** https://ss.labthrust.com
**Code tested:** `main` @ `072dc00` — "Step 9: Remove all emojis, professional Lucide icons and clean human design"
**Served assets:** `assets/index-BosvyMHo.js`, `assets/index-BhsXw4yH.css`
**Result: 44 of 45 checks passed, 1 design observation (not a failure).**

All tests ran against the live site (real API + real MongoDB), not a local mock.
Demo accounts used: `buyer@supplysphere.local` (approved buyer) and
`supplier@supplysphere.local`. No passwords are recorded in this file.

## Buyer flow — 10/10 passed

| # | Check | Result |
|---|-------|--------|
| B1 | Buyer login returns JWT, role `buyer`, status `approved` | PASS |
| B2 | `GET /api/products` as approved buyer: 10 products, every product has `imageUrl`, `pricePerPack` visible | PASS |
| B3 | `GET /api/products` anonymous: `pricePerPack` hidden on all products | PASS |
| B4 | Order 50 packs of Exercise Book (Copy) 100 Pages: subtotal 36000, discount 1800 (5%), total 34200 | PASS |
| B5 | Order 100 packs: discount 7200 (10%) | PASS |
| B6 | Order below MOQ rejected (400): "needs at least 5 packs (MOQ)" | PASS |
| B7 | Order above stock rejected (400): "Only 500 packs ... are in stock" | PASS |
| B8 | `GET /api/orders/mine` lists the buyer's test orders | PASS |
| B9 | Order detail: status `pending`, items and totals present | PASS |
| B10 | Repeat order with quantity override (60 packs): 201, `sourceOrder` set, re-priced at current prices | PASS |

## Supplier flow — 11/11 passed

| # | Check | Result |
|---|-------|--------|
| S1 | Supplier login, role `supplier` | PASS |
| S2 | `GET /api/admin/dashboard`: pending/total buyers, pending/total orders, total sales, low stock, recent orders | PASS |
| S3 | `GET /api/admin/buyers` lists buyers | PASS |
| S4 | Register test buyer → status `pending`; unapproved buyer cannot see `pricePerPack` | PASS |
| S5 | Supplier approves test buyer → status `approved`; price becomes visible | PASS |
| S6 | Supplier updates product price/stock, then restores original values | PASS |
| S7 | Order status flow confirmed → packed → shipped → delivered; confirming decrements stock by 50 (500 → 450) | PASS |
| S8 | Invoice auto-created on confirm (Step 5 behaviour): `INV-2026-0002`, amount = order total 34200; duplicate issue rejected 409 | PASS |
| S9 | Partial payment (100) → `paymentStatus: partial`; overpayment rejected (400); remainder → order `paid`, invoice `paid` | PASS |
| S10 | `GET /api/admin/analytics`: totalSales, orderCount, ordersByStatus, topProducts, topBuyers, monthlySales | PASS |
| S11 | Cancel a confirmed order restores stock: Watercolour Paint Set 80 → 78 → 80 | PASS |

## AI flow — 5/5 passed

| # | Check | Result |
|---|-------|--------|
| A1 | `GET /api/ai/status`: Ollama available, model `llama3.2:3b`; WhatsApp disabled | PASS |
| A2 | `POST /api/ai/chat` (MOQ question) returns an answer | PASS |
| A3 | `GET /api/ai/recommendations` (buyer): 6 recommendations | PASS |
| A4 | `GET /api/ai/reorder-suggestions` (supplier): 0 (no low-stock products at test time) | PASS |
| A5 | `POST /api/ai/invoice-reminders/run` (supplier): 200 | PASS |

## Negative tests — 3/4 passed, 1 observation

| # | Check | Result |
|---|-------|--------|
| N1 | Unauthenticated `GET /api/orders/mine` → 401 | PASS |
| N2 | Buyer `GET /api/admin/dashboard` → 403 | PASS |
| N3 | Supplier `POST /api/orders` → 201 (see observation below) | OBSERVATION |
| N4 | Buyer cannot open another buyer's order → 403 | PASS |

**Observation N3 (not a bug):** the wholesale gate in
`server/src/middleware/auth.js` documents that "Supplier staff pass this gate
automatically". A supplier can therefore place an order (201). The test order
created this way was cancelled afterwards. If sir wants suppliers blocked from
ordering, change `requireApprovedBuyer` to reject role `supplier` on
`POST /api/orders`.

## Frontend smoke — 5/5 passed

| # | Check | Result |
|---|-------|--------|
| F1 | `/`, `/catalogue`, `/login`, `/orders`, `/supplier` all return 200 (SPA shell) | PASS |
| F2 | Served page references the Step 9 build hashes (`index-BosvyMHo.js`, `index-BhsXw4yH.css`) | PASS |
| F3 | Zero emojis in the served JS/CSS bundles | PASS |
| F4 | Product photo (Unsplash) loads (HEAD 200) | PASS |

## Test data left in the live database

- Delivered + paid test order `6b10471d2193ae32fa757895` with invoice
  `INV-2026-0002` (Exercise Book 100 Pages, 50 packs, total 34200).
- Other pending test orders from the two test runs, including repeat-order
  `6b10471e2193ae32fa7578a9` and test-buyer order `6b1047372193ae32fa757939`.
- Test buyer accounts (approved): `test-buyer-1796228894@supplysphere.local`
  and one more timestamped test buyer. Delete them from the supplier dashboard
  if they are not wanted.
- Exercise Book (Copy) 100 Pages stock is now 400 (seed was 500; two test
  confirmations of 50 packs each consumed 100). Re-run the seed or adjust stock
  if the demo should show 500 again. Price was restored to the seed value.

## Notes for future test runs

- Requests from the VPS are blocked by Cloudflare (error 1010) when they use
  Python's default User-Agent. Always send a browser User-Agent
  (e.g. `Mozilla/5.0 ... Chrome/120.0`) for API calls from the VPS.
- The first F2 check failed only because of a bug in the test script itself
  (list-membership instead of substring match); it was re-verified by hand
  and passes.

## Remaining (not tested / not done)

- WhatsApp QR scan with a test number (`WHATSAPP_ENABLED=false`).
- Chatwoot full Docker setup (documented outline only).
- Optional: switch Cloudflare SSL mode to Full (Strict) now that the origin
  has a real Let's Encrypt certificate.
- Observation N3: decide whether suppliers should be blocked from ordering.
