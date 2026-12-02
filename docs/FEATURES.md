# SupplySphere — Feature List

## Core features

### Buyer accounts

- Register for a business account (retailer, school or office)
- Supplier approves the account before the buyer can order
- Wholesale prices are visible only after approval
- Login with email and password, JWT-based sessions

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
- Repeat purchase: a school can copy last term's order, adjust the number
  of exercise-book packs and confirm it at current prices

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

### 3. AI Product Recommendations

- Suggestions based on a buyer's past orders and buyer type
- Example: a school that ordered exercise books last term sees them
  suggested again this term

### 6. Automated Invoices and Payment Reminders

- An invoice is generated automatically when an order is placed or
  confirmed
- Buyers are reminded automatically when a payment is due

### AI Auto-Reorder

- When stock of a product runs low, the system suggests a reorder to the
  supplier
- The suggestion is based on past sales and current stock levels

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
