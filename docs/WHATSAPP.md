# SupplySphere — WhatsApp Order Notifications (Step 5)

Order confirmation, dispatch and delivery messages are sent over
WhatsApp with **whatsapp-web.js** (free, open source, ~22.9k GitHub
stars). No paid WhatsApp Business API is used.

## Warning — read this first

whatsapp-web.js is **unofficial**. It drives WhatsApp Web through a
headless browser and it is not approved by Meta. Using it can get
the number **banned**. Rules for this project:

- Use a **separate test number** for the demo.
- **Never** use a personal main number.
- Keep the volume low: order events only (confirmed, shipped,
  delivered). No marketing messages.

## How it works

The WhatsApp client lives in `server/src/services/whatsapp.js`. It
is **not** started automatically. It only starts when:

```bash
WHATSAPP_ENABLED=true   # in server/.env, default false
```

On first start it prints a QR code to the server terminal. Scan it
with the test number's WhatsApp (Linked Devices), exactly like
WhatsApp Web. The session is saved to `WHATSAPP_SESSION_PATH`
(default `./.wwebjs_auth`, gitignored), so the QR scan is only
needed once.

The server hooks order status changes in `server/src/routes/orders.js`:
when a supplier confirms, ships or delivers an order, the buyer gets
one plain-text message with the order total and a link to the order
tracking page on `https://ss.labthrust.com`. If WhatsApp is off, not
ready, or the buyer has no phone number, the order still updates
normally — the notification is best effort and never fails an order.

## Check the status

```text
GET /api/ai/status
```

returns `{ whatsapp: { enabled, ready, starting } }` along with the
Ollama status. `ready` is true only after the QR scan succeeds.

## Install

`whatsapp-web.js` and `qrcode-terminal` are in
`server/package.json`, so `npm install` in `server/` installs them.
The package is required lazily inside `services/whatsapp.js`, so the
server starts and runs normally when the feature is off or the
package is missing.

## WhatsApp through n8n (Step 19)

n8n never logs in to WhatsApp itself. The workflow calls the
server, and the server's whatsapp-web.js client sends the message:

```text
POST https://ss.labthrust.com/api/ai/whatsapp/send
Header: x-n8n-secret: <N8N_SHARED_SECRET>
Body:   { "phone": "<buyer phone>", "message": "<text>" }
```

The endpoint answers 503 while `N8N_SHARED_SECRET` is not set on
the server, and 401 on a wrong secret. The order-confirmation
workflow (`n8n/workflows/order-confirmation.json`) uses it after
sending the Brevo email. The direct path is unchanged: confirming,
shipping or delivering an order still sends the buyer a WhatsApp
message straight from the server (see the status route).

The QR scan is still needed either way: `WHATSAPP_ENABLED=true`
and one scan with the test number, exactly as above. n8n cannot
do the scan, and until it is done the endpoint answers
`whatsapp-not-ready` while the order still succeeds.
