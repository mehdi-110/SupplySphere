// AI routes — chatbot, recommendations, auto-reorder and invoice reminders.
//
// POST   /api/ai/chat                    Chat with the support assistant
// GET    /api/ai/recommendations         Product recommendations (approved buyer)
// GET    /api/ai/reorder-suggestions     Low-stock reorder suggestions (supplier)
// POST   /api/ai/invoice-reminders/run   Run the reminder job (supplier)
// GET    /api/ai/status                  Which AI services are up (Ollama, WhatsApp)
//
// The chat endpoint is public but rate-limited in memory (20 requests
// per minute per IP) so one client cannot flood the local Ollama
// server. A logged-in buyer gets answers grounded in their own orders;
// a visitor gets catalogue answers only. No paid API is used.

const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { authenticate, requireRole, requireApprovedBuyer } = require("../middleware/auth");
const chatbot = require("../services/chatbot");
const { recommendForBuyer } = require("../services/recommendations");
const { suggestReorders } = require("../services/autoReorder");
const { markOverdue, findReminders } = require("../services/invoiceAutomation");
const ollama = require("../services/ollama");
const whatsapp = require("../services/whatsapp");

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
  const result = await chatbot.answer(message.trim(), req.user || null);
  return res.json(result);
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
  async (req, res) => {
    try {
      const markedOverdue = await markOverdue();
      const reminders = await findReminders();
      // This step only prepares the reminder lists. Nothing is sent
      // automatically yet — the supplier reviews the lists and the
      // WhatsApp notifier sends them in a later step.
      return res.json({ markedOverdue, ...reminders, sent: 0 });
    } catch (err) {
      return res.status(500).json({ error: "Failed to run invoice reminders" });
    }
  }
);

module.exports = router;
