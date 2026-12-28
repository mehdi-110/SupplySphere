// WhatsApp order notifications via whatsapp-web.js.
//
// Library: whatsapp-web.js (free, open source, ~22.9k GitHub stars).
// It drives WhatsApp Web through a headless browser, so it logs in by
// scanning a QR code once, exactly like WhatsApp Web on a computer.
//
// WARNING — read this before enabling it:
//   whatsapp-web.js is UNOFFICIAL. It is not the WhatsApp Business API
//   and it is not approved by Meta. Using it can get the number banned.
//   Use a SEPARATE TEST NUMBER for the demo, never a personal main
//   number, and keep the message volume low (order events only).
//
// The client is NOT started automatically. It only starts when
// WHATSAPP_ENABLED=true in the environment, and the whatsapp-web.js
// package is required lazily inside init(), so the server starts and
// runs normally when the feature is off or the package is missing.
//
// Messages are plain text, one per order event:
//   confirmed — "Your SupplySphere order ... is confirmed."
//   shipped   — "... has been shipped."
//   delivered — "... has been delivered."
// Each message links the buyer back to the order tracking page.
//
// Step 19 — n8n: the same client also serves n8n. An n8n workflow
// sends a plain-text message through POST /api/ai/whatsapp/send
// (protected by the N8N_SHARED_SECRET header, see routes/ai.js),
// which calls sendMessage() below. The server is the only place
// that talks to WhatsApp — n8n never logs in to WhatsApp itself.

let client = null;
let ready = false;
let starting = false;

function isEnabled() {
  return process.env.WHATSAPP_ENABLED === "true";
}

function getStatus() {
  return { enabled: isEnabled(), ready, starting };
}

function orderMessage(order, event) {
  const headings = {
    confirmed: "✅ *Order Confirmed*",
    packed: "📦 *Order Packed*",
    shipped: "🚚 *Order Shipped*",
    delivered: "🎉 *Order Delivered*",
    cancelled: "❌ *Order Cancelled*",
  };
  const lines = {
    confirmed: "Great news! Your order has been confirmed and is being prepared.",
    packed: "Your order has been packed and is ready for dispatch.",
    shipped: "Your order is on its way to you.",
    delivered: "Your order has been delivered. Thank you for shopping with us!",
    cancelled: "Your order has been cancelled. Contact us if this was not expected.",
  };
  const heading = headings[event] || `📋 *Order Update: ${event}*`;
  const line = lines[event] || `Your order status is now ${event}.`;
  const buyer = order.buyer || {};
  const name = buyer.businessName || buyer.name;
  const total = Number(order.total || 0).toLocaleString("en-PK");
  return [
    "🛒 *SupplySphere*",
    "_Wholesale Stationery, Delivered_",
    "━━━━━━━━━━━━━━━",
    heading,
    "",
    name ? `Assalam-o-Alaikum ${name},` : "Assalam-o-Alaikum,",
    line,
    "",
    `🧾 *Order ID:* ${order._id}`,
    ...(order.supplierNames
      ? [`🏪 *Supplier:* ${order.supplierNames}`]
      : []),
    `💰 *Total:* Rs ${total}`,
    "",
    "🔗 *Track your order:*",
    `https://ss.labthrust.com/orders/${order._id}`,
    "━━━━━━━━━━━━━━━",
    "Need help? Reply here or email support@supplysphere.com",
    "_Mon–Sat, 9 AM – 6 PM • Lahore_",
    "— *Team SupplySphere*",
  ].join("\n");
}

// Start the WhatsApp client. Prints the QR code to the terminal on
// first login (qrcode-terminal); the session is then saved to
// WHATSAPP_SESSION_PATH (default ./.wwebjs_auth) so the QR scan is
// only needed once. Safe to call repeatedly: it starts at most once.
async function init() {
  if (!isEnabled() || client || starting) {
    return getStatus();
  }
  starting = true;
  try {
    // Lazy require: the server must start even if whatsapp-web.js is
    // not installed (feature off by default).
    const { Client, LocalAuth } = require("whatsapp-web.js");
    const qrcode = require("qrcode-terminal");
    // Clear stale Chromium singleton locks left in the session volume
    // by a previous container (hostname changes on recreate, and
    // Chromium then refuses to start: "profile appears to be in use").
    try {
      const fs = require("fs");
      const path = require("path");
      const sessionDir = path.join(
        process.env.WHATSAPP_SESSION_PATH || "./.wwebjs_auth",
        "session"
      );
      for (const name of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
        fs.rmSync(path.join(sessionDir, name), { force: true });
      }
    } catch (err) {
      // Best effort only; initialize() below reports real failures.
    }
    client = new Client({
      authStrategy: new LocalAuth({
        dataPath: process.env.WHATSAPP_SESSION_PATH || "./.wwebjs_auth",
      }),
      puppeteer: { args: ["--no-sandbox", "--disable-setuid-sandbox"] },
    });
    client.on("qr", (qr) => {
      console.log("WhatsApp QR code — scan it with the test number:");
      qrcode.generate(qr, { small: true });
    });
    client.on("ready", () => {
      ready = true;
      starting = false;
      console.log("WhatsApp client is ready.");
    });
    client.on("auth_failure", (msg) => {
      console.error("WhatsApp auth failed:", msg);
      ready = false;
      starting = false;
    });
    client.on("disconnected", () => {
      ready = false;
      starting = false;
      client = null;
    });

    // Inbound chatbot: buyers order/track from WhatsApp.
    // Ignore groups, status broadcasts and our own messages.
    client.on("message", async (msg) => {
      try {
        if (!msg || msg.fromMe) return;
        const from = String(msg.from || "");
        // Direct chats arrive as @c.us, or @lid on newer WhatsApp
        // (privacy IDs). Groups (@g.us), status and channels ignored.
        if (!from.endsWith("@c.us") && !from.endsWith("@lid")) return;
        if (msg.type && msg.type !== "chat") return;
        let phone = from.replace(/@(c\.us|lid)$/, "");
        if (from.endsWith("@lid")) {
          try {
            const contact = await msg.getContact();
            if (contact && contact.number) phone = String(contact.number);
          } catch (e) { /* fall back to lid id */ }
        }
        console.log("WhatsApp inbound from", phone.slice(0, 4) + "***" + phone.slice(-2), ":", String(msg.body || "").slice(0, 40));
        const send = async (text) => { await client.sendMessage(from, text); };
        await require("./whatsappBot").handleMessage(phone, msg.body, send);
      } catch (err) {
        console.error("WhatsApp bot error:", err.message);
      }
    });
    await client.initialize();
  } catch (err) {
    console.error("WhatsApp client failed to start:", err.message);
    client = null;
    ready = false;
    starting = false;
  }
  return getStatus();
}

// Send any plain-text message to one phone number. `phone` may be
// in any format (spaces, +, dashes) — only the digits are used, and
// the number must have at least 10 digits. Returns
// { sent: true } on success, or { sent: false, reason } when the
// client is off, not ready, or the number is bad. Never throws.
async function sendMessage(phone, text) {
  if (!isEnabled()) {
    return { sent: false, reason: "whatsapp-disabled" };
  }
  if (!ready || !client) {
    return { sent: false, reason: "whatsapp-not-ready" };
  }
  let digits = String(phone || "").replace(/\D/g, "");
  // WhatsApp chat ids need the full international number. Pakistani
  // numbers are usually saved locally (0301...), so convert the
  // leading 0 to the country code 92; a bare 10-digit mobile
  // (301...) gets 92 prefixed too.
  if (digits.startsWith("0")) {
    digits = "92" + digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith("3")) {
    digits = "92" + digits;
  }
  if (digits.length < 10) {
    return { sent: false, reason: "invalid-phone-number" };
  }
  if (typeof text !== "string" || text.trim().length === 0) {
    return { sent: false, reason: "message-required" };
  }
  if (text.length > 1000) {
    return { sent: false, reason: "message-too-long" };
  }
  try {
    await client.sendMessage(`${digits}@c.us`, text.trim());
    console.log("WhatsApp message sent to", digits.slice(0, 4) + "***" + digits.slice(-2));
    return { sent: true };
  } catch (err) {
    console.error("WhatsApp send failed:", err.message);
    return { sent: false, reason: err.message };
  }
}

// Send one order notification. `order` must have _id, total and a
// populated buyer with a phone number. Returns
// { sent: true } on success, or { sent: false, reason } when the
// client is off, not ready, or the buyer has no phone number.
// Never throws.
async function sendOrderNotification(order, event) {
  const phone = order && order.buyer && order.buyer.phone;
  return sendMessage(phone, orderMessage(order, event));
}

module.exports = {
  init,
  getStatus,
  sendMessage,
  sendOrderNotification,
  orderMessage,
  isEnabled,
};
