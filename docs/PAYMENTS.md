# Payments — PayFast, JazzCash, Easypaisa, Bank Transfer, Cash on Delivery

SupplySphere is a Pakistani wholesale business, so its payments are
Pakistani. **Stripe does not support merchant accounts in Pakistan**
and **PayPal does not let Pakistani accounts receive payments** — so
neither is offered. The online gateway is **PayFast**, the Pakistani
payment gateway, and manual payments are JazzCash, Easypaisa and bank
transfer, verified by supplier staff.

## Methods offered

| Method | How it works |
| --- | --- |
| PayFast | Online checkout on PayFast's page: debit/credit card, JazzCash wallet, Easypaisa wallet or bank account. Card numbers and wallet PINs never touch this server. |
| JazzCash | Buyer sends the amount to the supplier's JazzCash number, then submits the transaction ID. Supplier verifies it. |
| Easypaisa | Buyer sends the amount to the supplier's Easypaisa number, then submits the transaction ID. Supplier verifies it. |
| Bank Transfer | Buyer transfers to the supplier's bank account, then submits the transaction reference. Supplier verifies it. |
| Cash on Delivery | Buyer pays in cash when the order is delivered. No advance payment. |

## How the code works

- `server/src/services/payfast.js` — PayFast client. Sandbox base
  `https://ipguat.apps.net.pk`, live base `https://ipg1.apps.net.pk`.
  `getAccessToken()` posts `MERCHANT_ID`, `SECURED_KEY`, `BASKET_ID`
  and `TXNAMT` to `/Ecommerce/api/Transaction/GetAccessToken`, then
  `buildCheckoutForm()` returns the auto-submit form for
  `/Ecommerce/api/Transaction/PostTransaction`. Amounts are always
  PKR with two decimals.
- `server/src/services/paymentMethods.js` — the method list and the
  supplier's manual payment details (from env).
- `server/src/routes/payments.js` — the API (see below).
- `client/src/components/PaymentMethodPicker.jsx` — the method
  selector used at checkout.
- `client/src/components/PayForOrder.jsx` — the pay step on the order
  page: PayFast redirect, manual submission form, COD note.
- `client/src/pages/Checkout.jsx` — the buyer picks a method; it is
  stored on the order as `paymentMethod`.
- `client/src/pages/Invoices.jsx` — unpaid invoices show a "Pay now"
  link to the order page.

## API

| Route | Who | What |
| --- | --- | --- |
| `GET /api/payments/methods` | Any logged-in user | Method list, whether PayFast is configured, manual payment details. No secrets are returned. |
| `POST /api/payments/payfast/initiate` | Approved buyer, own order | Creates a "pending" payment, gets a PayFast token, returns `{ checkoutUrl, formFields }`. Amount defaults to the amount still due and can never exceed it. Returns 503 while PayFast is not configured. |
| `GET /api/payments/payfast/callback` | PayFast redirect | Verifies `validation_hash` (`sha256(basket_id\|secured_key\|merchant_id\|err_code)`), applies a successful payment once, redirects to the order page (`?payment=success` / `?payment=failed`). |
| `POST /api/payments/payfast/ipn` | PayFast server | Server-to-server notification (form-encoded). Same hash check. Idempotent: a repeated notification for an already-verified payment is acknowledged and ignored. Always answers 200. |
| `POST /api/payments/manual` | Approved buyer, own order | Submit a JazzCash / Easypaisa transaction ID or bank transfer reference. Created "pending". |
| `POST /api/payments/:id/verify` | Supplier | Verify a pending manual payment; it then counts towards the order total. |
| `POST /api/payments/:id/reject` | Supplier | Reject a pending manual payment; it never counts. |
| `POST /api/payments` | Supplier | Record a payment directly (unchanged from before). |
| `GET /api/payments` | Buyer (own) / supplier (all) | List payments. |

## What counts as paid

Only payments with status `recorded` or `verified` count towards an
order's paid total. `pending` and `rejected` never count. That is why
a PayFast payment counts only after PayFast confirms it, a manual
payment counts only after supplier staff verify it, and a repeated
PayFast notification can never double-count. Covering the order total
marks the order `paid` and its invoice `paid`; a smaller amount marks
the order `partial`. Overpaying is rejected everywhere.

## Setup — PayFast merchant account

PayFast signup is free; the merchant pays PayFast's transaction fees
on live payments (check the current rates on the PayFast site).

1. Sign up at <https://getstarted.apps.net.pk> and complete the
   merchant verification. The dashboard is at
   <https://merchant.gopayfast.com>. Developer docs:
   <https://gopayfast.com/docs>.
2. Copy the **Merchant ID** and **Secured Key** from the dashboard
   into the server `.env`:
   `PAYFAST_MERCHANT_ID`, `PAYFAST_SECURED_KEY`.
3. Keep `PAYFAST_SANDBOX=true` while testing. The sandbox base is
   `https://ipguat.apps.net.pk`. Test a full payment there first.
4. When the sandbox payment works, set `PAYFAST_SANDBOX=false` for
   live payments on `https://ipg1.apps.net.pk`.
5. In the PayFast merchant dashboard, set the callback URLs:
   - Success: `https://ss.labthrust.com/orders` (the server also
     sends per-order success/failure URLs with each payment)
   - Failure: `https://ss.labthrust.com/orders`
   - Checkout / IPN: `https://ss.labthrust.com/api/payments/payfast/ipn`
6. Fill in the manual payment details in `.env` so buyers see them:
   `PAYMENT_JAZZCASH_NUMBER`, `PAYMENT_EASYPAISA_NUMBER`,
   `PAYMENT_BANK_NAME`, `PAYMENT_BANK_ACCOUNT_TITLE`,
   `PAYMENT_BANK_ACCOUNT_NUMBER`. Until they are set, the checkout
   tells the buyer to ask the supplier for the number.

## Setup — manual payments (supplier)

1. A buyer pays from JazzCash / Easypaisa / their bank and submits
   the transaction ID on the order page. The payment appears as
   "pending" in the supplier dashboard (Payments section).
2. Supplier staff check the transaction ID in their JazzCash /
   Easypaisa app or bank statement, then press Verify (or Reject).
   Only a verified payment counts towards the order total.

## Testing without a merchant account

With no PayFast credentials set, `POST /api/payments/payfast/initiate`
answers 503 ("PayFast is not set up yet") and the checkout tells the
buyer to pick another method. Manual payments and cash on delivery
work without any PayFast account, and supplier-recorded payments work
exactly as before.
