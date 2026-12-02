# SupplySphere

**Wholesale Stationery Ordering Portal** — Group V, Web Technologies project.

SupplySphere is a MERN web app for one stationery wholesaler selling in bulk to
retailers, schools and offices. Buyers register for a business account. Once
approved, they can view wholesale prices and place bulk orders. Supplier staff
manage buyers, stock, prices, orders, invoices and payments from one dashboard.

## Features

### Core

- Business-account registration and approval
- Wholesale prices visible only after approval
- Catalogue: schoolbooks, exercise books (copies), notebooks, writing
  materials, paper, filing supplies and art materials
- Each listing shows pack size, price per pack, available stock and minimum
  order quantity (MOQ)
- Multi-product orders in one checkout
- Checkout checks stock and MOQ, applies eligible bulk discounts and
  calculates the total
- Order tracking, invoices and payment status
- Repeat-order copy: a school can copy last term's order, adjust the number
  of exercise-book packs and confirm it at current prices
- Supplier dashboard: approve buyers, update stock and prices, process
  orders, issue invoices and record payments

### AI automation

- AI Customer Support Chatbot — Chatwoot self-hosted on Docker, powered by
  self-hosted Ollama. Answers order status, price, MOQ, stock and delivery
  questions, and hands over to a human when needed.
- AI Product Recommendations — suggestions based on past orders and buyer type
- Automated Invoices and Payment Reminders — invoices are generated
  automatically and buyers are reminded when payment is due
- AI Auto-Reorder — when stock runs low, the system suggests a reorder to the
  supplier

### Extra features

- Bulk Savings Calculator — live discount and saving as quantity increases
- Live Order Tracking Timeline — Packed, Shipped, Out for Delivery, Delivered
- WhatsApp Order Notifications — via whatsapp-web.js (unofficial, free,
  open source). Order confirmation, dispatch and delivery messages.
- Supplier Analytics Dashboard — top products, top buyers, monthly sales
- Barcode / QR Stock Scan — supplier scans products to update stock

Full feature list: [docs/FEATURES.md](docs/FEATURES.md)

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React |
| Backend | Node.js + Express.js |
| Database | MongoDB (Mongoose) |
| Auth | JWT + bcrypt, roles: buyer and supplier |
| Customer support | Chatwoot, self-hosted on Docker |
| AI | Ollama, self-hosted, no paid API |
| WhatsApp | whatsapp-web.js, unofficial, free |
| Deployment | VPS (Ubuntu 24.04), Docker, Nginx, Let's Encrypt |

No paid APIs are used anywhere in this project. AI runs on self-hosted
Ollama, chat runs on self-hosted Chatwoot, and WhatsApp runs on the free
open-source whatsapp-web.js library.

> WhatsApp note: whatsapp-web.js is unofficial and violates WhatsApp's terms
> of service. A number used with it can be banned. Use a separate test number
> for the demo, never a personal main number.

## Project structure

```text
SupplySphere/
├── client/                 # React frontend
│   ├── package.json
│   ├── .env.example
│   └── src/
├── server/                 # Express.js backend
│   ├── package.json
│   ├── .env.example
│   └── src/
├── docs/
│   ├── FEATURES.md
│   ├── ARCHITECTURE.md
│   └── SETUP.md
├── nginx/
│   └── ss.labthrust.com.conf
├── docker-compose.yml
├── .gitignore
└── README.md
```

## Local setup

```bash
# Backend
cd server
cp .env.example .env
# Edit .env and set MONGODB_URI and JWT_SECRET
npm install
npm run dev

# Frontend (in a second terminal)
cd client
cp .env.example .env
npm install
npm run dev
```

See [docs/SETUP.md](docs/SETUP.md) for full setup steps and environment
variables.

## Deployment

- Target: `ss.labthrust.com`
- Server: VPS, Ubuntu 24.04.5 LTS
- Services run with Docker Compose: MongoDB, backend, frontend, Chatwoot
  and Ollama
- Nginx reverse proxy in front, HTTPS via Let's Encrypt
- See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the deployment plan

## Development workflow

Work lands in small incremental commits on `main`, one logical step at a
time, so the commit history shows real progress.

- Step 1: Project structure, docs and deployment skeleton (this commit)
- Step 2: Backend models and auth (planned)
