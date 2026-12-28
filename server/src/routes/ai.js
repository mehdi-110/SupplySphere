// AI routes — chatbot, recommendations, auto-reorder and invoice reminders.
//
// POST   /api/ai/chat                    Chat with the support assistant
// GET    /api/ai/recommendations         Product recommendations (approved buyer)
// GET    /api/ai/reorder-suggestions     Low-stock reorder suggestions (supplier)
// POST   /api/ai/invoice-reminders/run   Run the reminder job (supplier)
// POST   /api/ai/low-stock-alert/run     Send low-stock list to n8n (supplier)
// POST   /api/ai/whatsapp/send           n8n -> WhatsApp message (shared secret)
// GET    /api/ai/status                  Which AI services are up (Ollama, WhatsApp)
//
// The chat endpoint is public but rate-limited in memory (20 requests
// per minute per IP) so one client cannot flood the local Ollama
// server. A logged-in buyer gets answers grounded in their own orders;
// a visitor gets catalogue answers only. No paid API is used.
//
// Step 19 — n8n: the reminder and low-stock jobs only *prepare* lists
// by default. With ?send=true (or { send: true } in the body) they
// also POST the lists to the n8n webhook, and the n8n workflow sends
// the Brevo emails. n8n is never required: without a webhook URL the
// jobs return sentToN8n: false and the lists, as before.

const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const {
  authenticate,
  requireRole,
  requireApprovedBuyer,
  requireApprovedSupplier,
} = require("../middleware/auth");
const chatbot = require("../services/chatbot");
const whatsappBot = require("../services/whatsappBot");
const Product = require("../models/Product");
const { recommendForBuyer } = require("../services/recommendations");
const { suggestReorders } = require("../services/autoReorder");
const { markOverdue, findReminders } = require("../services/invoiceAutomation");
const ollama = require("../services/ollama");
const whatsapp = require("../services/whatsapp");
const n8n = require("../services/n8n");
const email = require("../services/email");

const router = express.Router();

// --- Simple in-memory rate limit for the chat endpoint -------------
// 20 requests per minute per IP. The map is pruned on every call so
// it cannot grow forever. This is demo-grade protection, not a
// production rate limiter.
const CHAT_LIMIT = 20;
const CHAT_WINDOW_MS = 60 * 1000;
const chatHits = new Map();

function chatRateLimited(ip) {
  const now = Date.now();
  const hits = (chatHits.get(ip) || []).filter((t) => now - t < CHAT_WINDOW_MS);
  if (hits.length >= CHAT_LIMIT) {
    chatHits.set(ip, hits);
    return true;
  }
  hits.push(now);
  chatHits.set(ip, hits);
  if (chatHits.size > 1000) {
    for (const [key, list] of chatHits) {
      if (list.length === 0 || now - list[list.length - 1] > CHAT_WINDOW_MS) {
        chatHits.delete(key);
      }
    }
  }
  return false;
}

// Optional login for the chat: attach req.user when a valid JWT is
// sent, but never reject a visitor for not having one.
async function optionalAuthenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.id);
  } catch (err) {
    // Invalid token on the chat endpoint: answer as a visitor.
    req.user = null;
  }
  return next();
}

// Service status — what the AI features can use right now.
router.get("/status", async (req, res) => {
  res.json({
    ollama: { url: ollama.OLLAMA_URL, model: ollama.modelName(), available: await ollama.isAvailable() },
    whatsapp: whatsapp.getStatus(),
    chatwootUrl: process.env.CHATWOOT_URL || null,
    email: { provider: email.getEmailProvider() },
    n8n: {
      orderWebhook: n8n.isConfigured("order.created"),
      reminderWebhook: n8n.isConfigured("invoice.reminders"),
      stockWebhook: n8n.isConfigured("stock.low"),
    },
  });
});

router.post("/chat", optionalAuthenticate, async (req, res) => {
  if (chatRateLimited(req.ip)) {
    return res.status(429).json({
      error: "Too many chat messages. Please wait a minute and try again.",
    });
  }
  const { message } = req.body || {};
  if (typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "Message is required" });
  }
  if (message.length > 1000) {
    return res.status(400).json({ error: "Message is too long (max 1000 characters)" });
  }
  // Same LLM agent as WhatsApp: model understands any wording and
  // picks an action, backend validates/executes against the DB.
  // Web cart lives in the browser (per-user localStorage), so the
  // frontend sends it and applies the returned cart.
  const body = req.body || {};
  const rawCart = Array.isArray(body.cart) ? body.cart.slice(0, 30) : [];
  const items = rawCart
    .filter((l) => l && /^[a-f0-9]{24}$/i.test(String(l.productId || l.product || "")))
    .map((l) => ({
      product: String(l.productId || l.product),
      qtyPacks: Math.max(1, Math.min(10000, parseInt(l.qtyPacks, 10) || 1)),
    }));
  const state = body.state && typeof body.state === "object" ? body.state : {};
  const session = {
    items,
    step: typeof state.step === "string" ? state.step : "menu",
    stepData: state.stepData && typeof state.stepData === "object" ? state.stepData : {},
    lastCatalogue: Array.isArray(state.lastCatalogue) ? state.lastCatalogue : [],
    language: typeof state.language === "string" ? state.language : "roman_urdu",
    history: Array.isArray(body.history)
      ? body.history.slice(-12).filter((h) => h && h.text)
          .map((h) => ({ role: h.role === "user" ? "user" : "assistant", text: String(h.text).slice(0, 300) }))
      : [],
  };
  const replies = [];
  let decision = null;
  try {
    decision = await whatsappBot.handleAgentMessage(
      session, req.user || null, message.trim(),
      async (t) => { replies.push(String(t)); }
    );
  } catch (err) {
    const fallback = await chatbot.answer(message.trim(), req.user || null);
    return res.json({ ...fallback, cart: null, state: null });
  }
  const cart = [];
  for (const it of session.items) {
    const product = await Product.findById(it.product);
    if (product) cart.push({ product, qtyPacks: it.qtyPacks });
  }
  return res.json({
    reply: replies.join("\n\n"),
    source: "agent",
    action: decision ? decision.action : null,
    handover: Boolean(decision && decision.action === "support"),
    cart,
    state: {
      step: session.step,
      stepData: session.stepData,
      lastCatalogue: session.lastCatalogue.map(String),
      language: session.language || "roman_urdu",
    },
    history: session.history,
  });
});

router.get(
  "/recommendations",
  authenticate,
  requireApprovedBuyer,
  async (req, res) => {
    try {
      const items = await recommendForBuyer(req.user, 6);
      return res.json(
        items.map((item) => ({
          product: item.product,
          score: item.score,
          reason: item.reason,
        }))
      );
    } catch (err) {
      return res.status(500).json({ error: "Failed to load recommendations" });
    }
  }
);

router.get(
  "/reorder-suggestions",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const suggestions = await suggestReorders();
      return res.json(suggestions);
    } catch (err) {
      return res.status(500).json({ error: "Failed to load reorder suggestions" });
    }
  }
);

router.post(
  "/invoice-reminders/run",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const markedOverdue = await markOverdue();
      const reminders = await findReminders();
      // Step 19 — send the lists to n8n only when asked
      // (?send=true or { send: true }). The n8n workflow sends the
      // Brevo reminder emails; without a webhook URL nothing is sent
      // and the response keeps the old shape (sent: 0).
      const send = req.query.send === "true" || req.body?.send === true;
      let sentToN8n = false;
      let n8nReason = "not-requested";
      if (send) {
        const result = await n8n.postEvent("invoice.reminders", {
          markedOverdue,
          dueSoon: reminders.dueSoon,
          overdue: reminders.overdue,
        });
        sentToN8n = result.sent;
        n8nReason = result.sent ? "sent" : result.reason;
      }
      return res.json({ markedOverdue, ...reminders, sent: 0, sentToN8n, n8nReason });
    } catch (err) {
      return res.status(500).json({ error: "Failed to run invoice reminders" });
    }
  }
);

// Step 19 — low-stock alert: send the reorder suggestions to n8n so
// the workflow can email the supplier (Brevo). Supplier only.
router.post(
  "/low-stock-alert/run",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const suggestions = await suggestReorders();
      const supplierEmail = req.user.email || null;
      const result = await n8n.postEvent("stock.low", {
        suggestions,
        supplierEmail,
      });
      return res.json({
        suggestions,
        sentToN8n: result.sent,
        n8nReason: result.sent ? "sent" : result.reason,
      });
    } catch (err) {
      return res.status(500).json({ error: "Failed to run low-stock alert" });
    }
  }
);

// Step 19 — WhatsApp via n8n. n8n calls this endpoint; the server is
// the only place that talks to WhatsApp (whatsapp-web.js). Protected
// by a shared secret: the caller must send header
//   x-n8n-secret: <N8N_SHARED_SECRET>
// When N8N_SHARED_SECRET is not set on the server, this endpoint
// answers 503 — it is closed until the secret exists. Body:
// { phone, message }. Never logs the secret.
router.post("/whatsapp/send", async (req, res) => {
  const secret = process.env.N8N_SHARED_SECRET;
  if (!secret) {
    return res.status(503).json({ error: "WhatsApp via n8n is not set up yet" });
  }
  if (req.headers["x-n8n-secret"] !== secret) {
    return res.status(401).json({ error: "Invalid n8n secret" });
  }
  const { phone, message } = req.body || {};
  const result = await whatsapp.sendMessage(phone, message);
  if (!result.sent) {
    return res.status(400).json({ sent: false, reason: result.reason });
  }
  return res.json({ sent: true });
});

module.exports = router;
