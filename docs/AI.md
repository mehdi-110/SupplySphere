# SupplySphere — AI and Chat (Step 5)

All AI in this project is self-hosted and free. There is no paid AI
API and no API key anywhere.

## Ollama — the AI model

Ollama runs as its own container on the VPS (see `docker-compose.yml`,
service `ollama`). The backend calls the local Ollama HTTP API.

### Install and pull a model

```bash
# On the VPS, inside the project folder:
docker compose up -d ollama
docker exec supplysphere-ollama ollama pull llama3.2:3b
```

Use a **small model only**. `llama3.2:3b` is about 2 GB. Do not pull
a 70B-class model on this disk (45 GiB total, 29 GiB free at setup
time). The model name is configurable:

```bash
OLLAMA_MODEL=llama3.2:3b   # default, in server/.env
OLLAMA_URL=http://localhost:11434
```

### How the backend uses Ollama

| Feature | File | Ollama's role |
| --- | --- | --- |
| Customer support chatbot | `server/src/services/chatbot.js` | Free-text answers only when no rule matches |
| Product recommendations | `server/src/services/recommendations.js` | Rewrites the one-line reason only |
| Auto-reorder, invoices | `server/src/services/autoReorder.js`, `invoiceAutomation.js` | Not used — plain data logic |

The ranking, the discount math and the invoice logic never depend
on Ollama. If Ollama is down, or the model has not been pulled, the
chatbot falls back to rule-based answers and the recommendations fall
back to template reasons. The app never crashes because AI is down:
`services/ollama.js` returns `null` instead of throwing, and every
caller has a fallback.

### Chatbot rules (always correct)

Before asking Ollama anything, the chatbot matches intents against
the live database: order status, invoice/payment status, product
price, MOQ and stock. Those answers come from MongoDB, so they are
exact. Ollama only answers questions no rule covers, and its system
prompt contains the live catalogue and the buyer's recent orders as
facts, with an instruction to say it does not know rather than
invent a price, a stock level or a delivery date.

Asking for a human (`human`, `agent`, `supplier`, `real person`)
always hands over: the reply says a supplier will follow up and the
widget shows a "Talk to a supplier" button.

## Chatwoot — customer support chat (Step 11, live)

Chatwoot is self-hosted on Docker. There is no paid Chatwoot plan
and no paid API key. Sir's direction was: "Selfhost using docker,
i did the same." The stack is the official production setup
(`chatwoot/chatwoot:v4.20.3-ce`, Community Edition, MIT code only)
with its own Postgres (pgvector/pg16) and Redis (7-alpine), in its
own compose file so the SupplySphere stack is untouched:

- Compose file: `chatwoot/docker-compose.chatwoot.yml`
- Secrets: `chatwoot/.env` on the VPS only (chmod 600, gitignored)
- Containers: `chatwoot-rails` (127.0.0.1:3000), `chatwoot-sidekiq`,
  `chatwoot-postgres`, `chatwoot-redis`
- Admin account: `supplier@supplysphere.local` (administrator, Account 1;
  password only on the VPS in `chatwoot/.admin-credentials`)
- Website inbox: "SupplySphere Website" (inbox 1, website
  `https://ss.labthrust.com`), widget token in `client/index.html`
- Chatwoot URL: `https://chat.140.245.226.173.nip.io` (Nginx +
  Let's Encrypt). Canonical URL `https://chat.ss.labthrust.com` is
  ready in Nginx and needs only a Cloudflare A record
  (`chat` -> `140.245.226.173`, DNS only) plus
  `sudo certbot --nginx -d chat.ss.labthrust.com`; then change
  `FRONTEND_URL` in `chatwoot/.env`, the widget `BASE_URL` and
  `CHATWOOT_URL`, and restart the stack. See `chatwoot/README.md`.

How the chat works: the custom chat widget
(`client/src/components/ChatWidget.jsx`) is the first responder —
it calls `POST /api/ai/chat` and uses the same chatbot brain
(rule-based answers, then Ollama). When the assistant hands over,
the widget shows a "Talk to a supplier" button that opens the real
Chatwoot widget (`window.$chatwoot.toggle("open")`; the Chatwoot
bubble itself is hidden with `hideMessageBubble`). The visitor's
messages then land in the "SupplySphere Website" inbox, where the
supplier replies as a human agent. `GET /api/ai/status` reports
the live `chatwootUrl` from `CHATWOOT_URL`.

The backend does not call Chatwoot directly; the widget talks to
Chatwoot straight from the browser. The custom widget stays as the
fallback for buyers without Chatwoot access.

## API

```text
GET    /api/ai/status                  Ollama + WhatsApp availability
POST   /api/ai/chat                    { message } -> { reply, source, handover }
GET    /api/ai/recommendations         Approved buyer, top 6 with reasons
GET    /api/ai/reorder-suggestions     Supplier only
POST   /api/ai/invoice-reminders/run   Supplier only, prepares reminder lists
```

The chat endpoint is public but rate-limited in memory to 20
requests per minute per IP, so one client cannot flood the local
Ollama server. `source` in a chat reply is `rule`, `ollama` or
`handover`.
