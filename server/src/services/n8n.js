// n8n webhook events (Step 19).
//
// The server tells n8n when something happens — a new order, a status
// change, a payment-reminder run, a low-stock alert — by POSTing a small
// JSON event to an n8n Webhook trigger. n8n then does the work (Brevo
// email, WhatsApp message) so the server never blocks on it.
//
// One webhook URL per workflow, each from env (see server/.env.example):
//   N8N_WEBHOOK_ORDER_URL    — order.created / order.status_changed
//   N8N_WEBHOOK_REMINDER_URL — invoice.reminders
//   N8N_WEBHOOK_STOCK_URL    — stock.low
//
// Design rules, same as the WhatsApp notifier:
//   - n8n is optional. When no URL is set for an event, postEvent
//     returns { sent: false, reason: "n8n-not-configured" } and the
//     caller carries on normally.
//   - n8n is never on the critical path. The POST has a 3-second
//     timeout, failures are logged and swallowed, and postEvent never
//     throws — an order must never fail because n8n is down.
//   - No secret is sent in the payload. The payload is only the
//     business facts n8n needs (order id, totals, buyer email).

const EVENT_URLS = {
  "order.created": "N8N_WEBHOOK_ORDER_URL",
  "order.status_changed": "N8N_WEBHOOK_ORDER_URL",
  "invoice.reminders": "N8N_WEBHOOK_REMINDER_URL",
  "stock.low": "N8N_WEBHOOK_STOCK_URL",
};

function isConfigured(event) {
  const envName = EVENT_URLS[event];
  return Boolean(envName && process.env[envName]);
}

function getWebhookUrl(event) {
  const envName = EVENT_URLS[event];
  return envName ? process.env[envName] || null : null;
}

// Fire one event at n8n. Returns { sent: true } on a 2xx answer,
// { sent: false, reason } otherwise. Never throws.
async function postEvent(event, payload) {
  const url = getWebhookUrl(event);
  if (!url) {
    return { sent: false, reason: "n8n-not-configured" };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event,
          source: "supplysphere",
          at: new Date().toISOString(),
          ...(payload || {}),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      return { sent: false, reason: `n8n-http-${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    console.error("n8n webhook failed:", event, err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { postEvent, isConfigured, getWebhookUrl, EVENT_URLS };
