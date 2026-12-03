# SupplySphere — n8n Automation (Step 19)

n8n is a free, open-source workflow automation tool. It is the
"glue" the teacher (Sir Rana Ajmal) asked for: the SupplySphere
server tells n8n when something happens, and n8n sends the Brevo
email and the WhatsApp message. No paid n8n plan is used — n8n is
self-hosted on the same VPS as the rest of the project.

## Where it runs

- URL: **https://n8n.labthrust.com** (after the DNS step below)
- Container: `supplysphere-n8n`, image `n8nio/n8n:1.120.4`,
  bound to `127.0.0.1:5678` only; Nginx terminates TLS.
- Stack: `n8n/docker-compose.n8n.yml`, own volume
  `supplysphere-n8n-data`. The SupplySphere and Chatwoot stacks
  are untouched.

## DNS step (user — same as chat.labthrust.com in Step 11)

n8n.labthrust.com does **not** exist yet. Create it in Cloudflare
(labthrust.com zone > DNS > Add record):

| Field | Value |
| --- | --- |
| Type | A |
| Name | `n8n` |
| IPv4 address | `140.245.226.173` |
| TTL | Auto |
| Proxy status | DNS only (grey cloud) |

Then, on the VPS, run the certificate:

```bash
sudo certbot --nginx -d n8n.labthrust.com
```

Until the DNS record exists, certbot cannot run and the site is
only reachable on the VPS itself (`curl http://127.0.0.1:5678`).
The n8n container is already running; only the public URL waits
for DNS.

## First login

Open https://n8n.labthrust.com and create the **owner account**
(email + password). That is the n8n admin account. There is no
preset password anywhere in the repo.

## Environment (VPS only, `/opt/supplysphere/n8n/.env`, chmod 600)

```text
N8N_ENCRYPTION_KEY=<random 32 bytes, openssl rand -hex 32>
BREVO_API_KEY=<Brevo API key, see docs/BREVO.md>
N8N_SHARED_SECRET=<same long random string as in the server .env>
```

`N8N_ENCRYPTION_KEY` encrypts n8n credentials in its database.
If it is lost or changed, saved credentials must be re-entered.

## Workflows (in `n8n/workflows/`, import into n8n)

Import: n8n > **Workflows** > **...** > **Import from file**,
pick the JSON, then activate it (toggle on the top right).
Each workflow starts with a **Webhook** node — after import,
click the node and copy its **Production URL**. That URL goes
into the server `.env` (see below), and the server must be
recreated (`docker compose up -d server`) for it to take effect.

### 1. Order Confirmation — `order-confirmation.json`

- Trigger: Webhook `POST /webhook/supplysphere-order`
- Sent by the server: `POST /api/orders` and repeat-order fire
  `order.created` (see `server/src/services/n8n.js`). Never
  blocks the order — 3-second timeout, failures swallowed.
- Steps: Brevo email to the buyer (order id + total + tracking
  link) via the Brevo API, then a WhatsApp message to the buyer
  via `POST /api/ai/whatsapp/send`.
- Server env: `N8N_WEBHOOK_ORDER_URL=<production webhook URL>`

### 2. Payment Reminders — `payment-reminder.json`

- Trigger: Webhook `POST /webhook/supplysphere-reminders`
- Sent by the server: a supplier runs
  `POST /api/ai/invoice-reminders/run?send=true`. The server
  posts the due-soon and overdue lists to n8n; without
  `?send=true` nothing is sent (old behaviour, lists only).
- Steps: a Code node flattens the two lists into one, a
  Split-in-Batches node sends one Brevo email per buyer.
- Server env: `N8N_WEBHOOK_REMINDER_URL=<production webhook URL>`

### 3. Low Stock Alert — `low-stock-alert.json`

- Trigger: Webhook `POST /webhook/supplysphere-stock`
- Sent by the server: a supplier runs
  `POST /api/ai/low-stock-alert/run`. The server posts the
  reorder suggestions (from `services/autoReorder.js`) to n8n.
- Steps: a Code node builds one email listing every low product,
  sent by Brevo to the supplier's email.
- Server env: `N8N_WEBHOOK_STOCK_URL=<production webhook URL>`

## WhatsApp through n8n

n8n never logs in to WhatsApp itself. The workflow calls the
server, and the server's whatsapp-web.js client sends the message:

```
POST https://ss.labthrust.com/api/ai/whatsapp/send
Header: x-n8n-secret: <N8N_SHARED_SECRET>
Body:   { "phone": "<buyer phone>", "message": "<text>" }
```

The endpoint answers 503 while `N8N_SHARED_SECRET` is not set on
the server, and 401 on a wrong secret. The WhatsApp client itself
still needs its QR scan with a **separate test number**
(`WHATSAPP_ENABLED=true`, see `docs/WHATSAPP.md`) — n8n cannot
do the scan. Until the scan is done, the endpoint answers
`whatsapp-not-ready` and the order still succeeds.

## Test each workflow

1. n8n: open the workflow, click **Execute workflow**, copy the
   **Test URL** from the Webhook node, and POST a sample payload
   with curl (the same shape the server sends — see
   `server/src/services/n8n.js` and the workflow's Code nodes).
2. Live: place a test order as an approved buyer and check the
   buyer inbox + WhatsApp; run the reminder job with `?send=true`
   and check the buyer inbox; run the low-stock job and check the
   supplier inbox.
3. `GET /api/ai/status` shows which webhooks are configured:
   `n8n.orderWebhook`, `n8n.reminderWebhook`, `n8n.stockWebhook`.

## If n8n is down

Nothing breaks. The server's `postEvent()` times out after 3
seconds and the order / reminder run / low-stock run completes
normally — the email/WhatsApp simply does not go out. n8n can be
restarted with `docker compose -f docker-compose.n8n.yml up -d`
from `/opt/supplysphere/n8n`.
