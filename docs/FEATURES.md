# SupplySphere — Feature List

## Core features

### Buyer accounts

- Register for a business account (retailer, school or office)
- Supplier approves the account before the buyer can order
- Wholesale prices are visible only after approval
- Login with email and password, JWT-based sessions
- Google Sign-In ("Continue with Google") — ID token verified server-side; new Google accounts are pending approval, never auto-approved (Step 15, see docs/GOOGLE_AUTH.md)
- Email OTP verification for signup and password reset — 6-digit code, 10-minute expiry, 5 attempts, 1 code per minute, hashed in the database; forgot-password page at /forgot-password (Step 15, see docs/AUTH.md)

### Catalogue

- Categories: schoolbooks, exercise books (copies), notebooks, writing
  materials, paper, filing supplies and art materials
- Each product listing shows:
  - Pack size
  - Price per pack
  - Available stock
  - Minimum order quantity (MOQ)
- Search and filter by category

### Ordering and checkout

- Combine several products in one order
- At checkout, the system checks:
  - Stock availability for every item
  - Minimum order quantity for every item
- Eligible bulk discounts are applied
- The total is calculated from pack prices, quantities and discounts
- Order confirmation after a successful checkout

### Orders, invoices and payments

- Buyers can track orders
- Buyers can view invoices
- Buyers can check payment status
- Pay online with PayFast (card, JazzCash, Easypaisa or bank account),
  pay manually with JazzCash, Easypaisa or bank transfer (transaction
  ID submitted for supplier verification), or pay cash on delivery
- Repeat purchase: a school can copy last term's order, adjust the number
  of exercise-book packs and confirm it at current prices
- Implemented in Step 16 (see `docs/PAYMENTS.md`). Stripe and PayPal
  are not offered: Stripe does not support merchant accounts in
  Pakistan and PayPal does not let Pakistani accounts receive payments.

### Supplier dashboard

- Approve or reject buyer accounts
- Update stock and prices
- Process orders (confirm, pack, ship, deliver)
- Issue invoices
- Record payments

## AI automation features

### 1. AI Customer Support Chatbot

- Chatwoot, self-hosted on Docker (no paid Chatwoot plan, no paid API key)
- Powered by self-hosted Ollama (no paid AI API)
- Available 24/7 on the buyer site
- Answers: order status, price, MOQ, stock and delivery questions
- Hands over to a human supplier when it cannot answer
- Custom chat widget as an alternative to the Chatwoot widget where needed
- Implemented in Step 5: rule-based answers from the live database
  first, Ollama free text second, human handover when it cannot
  answer (`server/src/services/chatbot.js`, `POST /api/ai/chat`,
  `client/src/components/ChatWidget.jsx`). See `docs/AI.md`.

### 3. AI Product Recommendations

- Suggestions based on a buyer's past orders and buyer type
- Example: a school that ordered exercise books last term sees them
  suggested again this term
- Implemented in Step 5: local ranking from past orders, buyer type
  and season, with Ollama only rewriting the one-line reason
  (`server/src/services/recommendations.js`,
  `GET /api/ai/recommendations`,
  `client/src/components/Recommendations.jsx`).

### 6. Automated Invoices and Payment Reminders

- An invoice is generated automatically when an order is placed or
  confirmed
- Buyers are reminded automatically when a payment is due
- Implemented in Step 5: confirming an order auto-creates its invoice
  (`server/src/services/invoiceAutomation.js`, hooked into the order
  status route), and `POST /api/ai/invoice-reminders/run` (supplier
  only) marks overdue invoices and lists due-soon and overdue
  reminders. Nothing is sent automatically yet — the supplier reviews
  the lists first.

### AI Auto-Reorder

- When stock of a product runs low, the system suggests a reorder to the
  supplier
- The suggestion is based on past sales and current stock levels
- Implemented in Step 5: `server/src/services/autoReorder.js`,
  `GET /api/ai/reorder-suggestions` (supplier only). Suggestions only;
  nothing is ordered automatically.

## Extra features

### Bulk Savings Calculator

- As the buyer increases quantity, the page shows the live discount and
  the total saving

### Live Order Tracking Timeline

- Order status as a timeline: Packed, Shipped, Out for Delivery, Delivered
- The buyer sees where their order is at any time

### WhatsApp Order Notifications

- Order confirmation, dispatch and delivery messages over WhatsApp
- Uses whatsapp-web.js (unofficial, free, open source, ~22.9k GitHub stars)
- No paid WhatsApp Business API is used
- Warning: whatsapp-web.js is unofficial and can get a number banned.
  Use a separate test number for the demo, never a personal main number.
- Implemented in Step 5: `server/src/services/whatsapp.js` (only starts
  when `WHATSAPP_ENABLED=true`, QR login once), hooked into the order
  status route for confirmed, shipped and delivered messages. See
  `docs/WHATSAPP.md`.

### Supplier Analytics Dashboard

- Charts for top-selling products
- Top buyers (schools, retailers, offices)
- Monthly sales

### Barcode / QR Stock Scan

- Supplier scans a product barcode or QR code with a phone or camera
- Stock for that product is updated without manual typing

## Out of scope for this version

- School Term Kits (one-click grade kits)
- Credit Terms / Buy Now Pay Later for approved buyers
- Smart Search (natural-language search)
- Smart Repeat Order reminders beyond the repeat-order copy above
- Demand Forecasting and Low Stock Alerts beyond AI Auto-Reorder
- AI Price Optimizer, AI Chat Order Placement, AI Delivery Route
  Optimizer, AI Churn Alert and AI Invoice Scanner

These were suggested and not selected. They are recorded here so a later
step can add them if the group decides to.

### n8n, Brevo and WhatsApp automation (Step 19)

- n8n self-hosted on the VPS at `https://n8n.labthrust.com`
  (DNS A record `n8n` still to be created by the user).
- Brevo email (free 300/day) is the first email provider;
  Gmail SMTP stays as the fallback. See `docs/BREVO.md`.
- Three n8n workflows in `n8n/workflows/`: order confirmation
  (Brevo email + WhatsApp), payment reminders (one Brevo email
  per buyer), low-stock alert (one Brevo email to the supplier).
  The server fires them through webhooks (`services/n8n.js`,
  3-second timeout, never blocks an order). See `docs/N8N.md`.
- WhatsApp through n8n: the workflow calls
  `POST /api/ai/whatsapp/send` with a shared secret; the server's
  whatsapp-web.js client sends the message. QR scan with a test
  number is still needed.
