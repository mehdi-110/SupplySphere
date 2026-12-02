// AI Customer Support Chatbot — rule-based answers first, Ollama second.
//
// The chatbot answers buyer questions about order status, prices, MOQ,
// stock, delivery and payments. It works in two layers:
//
//   1. Rule-based intents: exact facts looked up in MongoDB (an order's
//      status, a product's price/stock/MOQ). These answers are always
//      correct because they come from the database, not from a model.
//   2. Ollama free text: only for questions no rule matches. The model
//      gets a system prompt with the live catalogue and the buyer's own
//      orders as facts, and is told to say it does not know rather than
//      invent a price, a stock level or a delivery date.
//
// Human handover: when the buyer asks for a human/agent, or when no
// rule matches and Ollama is unavailable (or its answer is empty),
// the reply says a supplier will follow up and flags handover: true.
// The frontend shows a "Talk to a supplier" button in that case.
//
// The Chatwoot widget (docs/AI.md) is the live-chat channel; this
// service is the auto-reply brain behind it and behind the custom
// chat widget on the buyer site. No paid API is used anywhere.

const Order = require("../models/Order");
const Product = require("../models/Product");
const Invoice = require("../models/Invoice");
const ollama = require("./ollama");

// Pure intent matcher — exported for testing without a database.
// Returns one of: order-status, price, moq, stock, delivery, payment,
// human, greeting, or null (no rule matches).
function matchIntent(message) {
  const text = (message || "").toLowerCase();
  if (
    text.includes("human") ||
    text.includes("agent") ||
    text.includes("person") ||
    text.includes("supplier") ||
    text.includes("talk to someone") ||
    text.includes("real person")
  ) {
    return "human";
  }
  if (
    text.includes("order") &&
    (text.includes("status") ||
      text.includes("where") ||
      text.includes("track") ||
      text.includes("arrive") ||
      text.includes("delivered"))
  ) {
    return "order-status";
  }
  if (text.includes("order") && text.includes("payment")) {
    return "payment";
  }
  if (
    text.includes("price") ||
    text.includes("cost") ||
    text.includes("how much") ||
    text.includes("per pack")
  ) {
    return "price";
  }
  if (text.includes("moq") || text.includes("minimum order")) {
    return "moq";
  }
  if (text.includes("stock") || text.includes("available") || text.includes("in stock")) {
    return "stock";
  }
  if (
    text.includes("deliver") ||
    text.includes("shipping") ||
    text.includes("dispatch")
  ) {
    return "delivery";
  }
  if (
    text.includes("invoice") ||
    text.includes("payment") ||
    text.includes("pay") ||
    text.includes("due")
  ) {
    return "payment";
  }
  if (
    text === "hi" ||
    text === "hello" ||
    text === "hey" ||
    text.startsWith("hello") ||
    text.startsWith("hi ")
  ) {
    return "greeting";
  }
  return null;
}

// Find a product mentioned by name (case-insensitive substring match).
async function findProduct(text) {
  const products = await Product.find({ isActive: true }).select(
    "name category packSize pricePerPack stock moq"
  );
  const lower = text.toLowerCase();
  return (
    products.find((p) => lower.includes(p.name.toLowerCase())) || null
  );
}

// Rule-based answer. Returns { reply, handover } or null when no rule
// can answer (caller then tries Ollama).
async function ruleAnswer(intent, message, user) {
  const text = (message || "").toLowerCase();
  if (intent === "greeting") {
    return {
      reply:
        "Hello! I am the SupplySphere support assistant. Ask me about an order status, a product price, stock, minimum order quantity, delivery or payment.",
      handover: false,
    };
  }
  if (intent === "human") {
    return {
      reply:
        "Of course — I will hand you over to a supplier. Please leave your question here and the supplier team will reply. You can also keep chatting and I will keep helping in the meantime.",
      handover: true,
    };
  }
  if (intent === "order-status") {
    if (!user) {
      return {
        reply:
          "Please log in first so I can look up your orders, then ask again.",
        handover: false,
      };
    }
    const orders = await Order.find({ buyer: user._id })
      .sort({ createdAt: -1 })
      .limit(3)
      .select("_id status paymentStatus total createdAt");
    if (orders.length === 0) {
      return {
        reply: "You have no orders yet. Once you place an order I can track it here.",
        handover: false,
      };
    }
    const lines = orders.map(
      (o) =>
        `Order ${o._id}: ${o.status}, payment ${o.paymentStatus}, total ${o.total}.`
    );
    return {
      reply: `Here are your latest orders:\n${lines.join("\n")}\nYou can see the full tracking timeline on your Orders page.`,
      handover: false,
    };
  }
  if (intent === "payment") {
    if (!user) {
      return {
        reply: "Please log in first so I can check your invoices and payments.",
        handover: false,
      };
    }
    const invoices = await Invoice.find({ buyer: user._id })
      .sort({ createdAt: -1 })
      .limit(3)
      .select("invoiceNumber amount status dueAt");
    if (invoices.length === 0) {
      return {
        reply: "You have no invoices yet. An invoice is created automatically when your order is confirmed.",
        handover: false,
      };
    }
    const lines = invoices.map(
      (inv) =>
        `Invoice ${inv.invoiceNumber}: ${inv.amount}, ${inv.status}, due ${inv.dueAt ? inv.dueAt.toDateString() : "—"}.`
    );
    return {
      reply: `Your latest invoices:\n${lines.join("\n")}`,
      handover: false,
    };
  }
  const product = await findProduct(text);
  if (intent === "price") {
    if (!product) {
      return {
        reply:
          "Which product do you mean? Tell me its name and I will look up the wholesale price per pack. Prices are only shown to approved business accounts.",
        handover: false,
      };
    }
    if (!user || user.status !== "approved") {
      return {
        reply: `${product.name} is sold in packs of ${product.packSize}. The wholesale price per pack is shown after your business account is approved.`,
        handover: false,
      };
    }
    return {
      reply: `${product.name}: ${product.pricePerPack} per pack of ${product.packSize} units.`,
      handover: false,
    };
  }
  if (intent === "moq") {
    if (!product) {
      return {
        reply: "Which product do you mean? Tell me its name and I will check its minimum order quantity.",
        handover: false,
      };
    }
    return {
      reply: `${product.name}: minimum order is ${product.moq} packs (pack size ${product.packSize} units).`,
      handover: false,
    };
  }
  if (intent === "stock") {
    if (!product) {
      return {
        reply: "Which product do you mean? Tell me its name and I will check the stock.",
        handover: false,
      };
    }
    return {
      reply: `${product.name}: ${product.stock} packs in stock.`,
      handover: false,
    };
  }
  if (intent === "delivery") {
    return {
      reply:
        "Orders move through pending, confirmed, packed, shipped and delivered. You can follow each order on your Orders page, and the supplier sends a WhatsApp message when it is shipped and when it is delivered.",
      handover: false,
    };
  }
  return null;
}

// Free-text answer from Ollama, grounded in live facts. Returns the
// reply text or null when Ollama cannot answer.
async function ollamaAnswer(message, user) {
  const products = await Product.find({ isActive: true })
    .select("name category packSize stock moq")
    .limit(30);
  const catalogue = products
    .map((p) => `- ${p.name} (${p.category}): pack of ${p.packSize}, stock ${p.stock} packs, MOQ ${p.moq}`)
    .join("\n");
  let orderFacts = "The buyer has no orders yet.";
  if (user) {
    const orders = await Order.find({ buyer: user._id })
      .sort({ createdAt: -1 })
      .limit(3)
      .select("_id status paymentStatus total");
    if (orders.length > 0) {
      orderFacts = orders
        .map((o) => `- Order ${o._id}: ${o.status}, payment ${o.paymentStatus}, total ${o.total}`)
        .join("\n");
    }
  }
  const system =
    "You are the SupplySphere customer support assistant for a wholesale " +
    "stationery ordering portal. Answer briefly and helpfully in English. " +
    "Use ONLY the facts below. Never invent a price, stock level, order " +
    "status or delivery date. If the facts do not contain the answer, say " +
    "you do not know and that a supplier will follow up.\n\nCatalogue:\n" +
    catalogue +
    "\n\nBuyer's recent orders:\n" +
    orderFacts;
  return ollama.generate(system, message);
}

// Main entry point. Returns { reply, source, handover } where source is
// "rule", "ollama" or "handover". Never throws: on any failure it
// returns a handover reply so the buyer is never left without an answer.
async function answer(message, user) {
  const text = (message || "").trim();
  if (!text) {
    return { reply: "Please write your question and I will help.", source: "rule", handover: false };
  }
  try {
    const intent = matchIntent(text);
    if (intent) {
      const ruled = await ruleAnswer(intent, text, user);
      if (ruled) {
        return {
          reply: ruled.reply,
          source: intent === "human" ? "handover" : "rule",
          handover: ruled.handover,
        };
      }
    }
    const aiReply = await ollamaAnswer(text, user);
    if (aiReply) {
      return { reply: aiReply, source: "ollama", handover: false };
    }
    return {
      reply:
        "I could not find an answer to that, and the AI assistant is not available right now. A supplier will follow up — please leave your question here.",
      source: "handover",
      handover: true,
    };
  } catch (err) {
    return {
      reply:
        "Something went wrong on my side. A supplier will follow up — please leave your question here.",
      source: "handover",
      handover: true,
    };
  }
}

module.exports = { answer, matchIntent };
