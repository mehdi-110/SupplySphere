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

## Chatwoot — customer support chat

Chatwoot is self-hosted on Docker. There is no paid Chatwoot plan
and no paid API key. Sir's direction was: "Selfhost using docker,
i did the same."

The `docker-compose.yml` file has a commented Chatwoot service
skeleton. Chatwoot needs its own Postgres and Redis services and a
`SECRET_KEY_BASE`; see the Chatwoot Docker documentation for the
full variable list before enabling it. Until then, the custom chat
widget (`client/src/components/ChatWidget.jsx`) is the support chat:
it calls `POST /api/ai/chat` and uses the same chatbot brain.

The backend does not call Chatwoot directly in this step. When
Chatwoot is running, set `CHATWOOT_URL` in `server/.env` and embed
its widget on the buyer site; the custom widget stays as the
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
