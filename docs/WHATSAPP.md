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
