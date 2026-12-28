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
const Payment = require("../models/Payment");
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
    (text.includes("how many") ||
      text.includes("total orders") ||
      text.includes("number of orders") ||
      text.includes("my orders"))
  ) {
    return "order-count";
  }
  if (
    (text.includes("order") || text.includes("parcel") || text.includes("delivery")) &&
    (text.includes("status") ||
      text.includes("where") ||
      text.includes("kahan") ||
      text.includes("kaha") ||
      text.includes("kab") ||
      text.includes("track") ||
      text.includes("arrive") ||
      text.includes("pohanch") ||
      text.includes("pohnch") ||
      text.includes("aya") ||
      text.includes("delivered"))
  ) {
    return "order-status";
  }
  if (
    text.includes("mera order") ||
    text.includes("mere order") ||
    text.includes("my order")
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
    text.includes("kitne") ||
    text.includes("kitna") ||
    text.includes("rate") ||
    text.includes("per pack")
  ) {
    return "price";
  }
  if (text.includes("moq") || text.includes("minimum order") || text.includes("kam se kam")) {
    return "moq";
  }
  if (
    text.includes("stock") ||
    text.includes("available") ||
    text.includes("in stock") ||
    text.includes("milega") ||
    text.includes("mil jayega") ||
    text.includes("hai kya")
  ) {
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
    text.includes("payment method") ||
    text.includes("bulk discount") ||
    text.includes("discount") ||
    text.includes("how do i pay") ||
    text.includes("how to pay") ||
    text.includes("payment option") ||
    text.includes("cash on delivery") ||
    text.includes("jazzcash") ||
    text.includes("easypaisa") ||
    text.includes("payfast")
  ) {
    return "payment-info";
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
    text.includes("catalogue") ||
    text.includes("catalog") ||
    text.includes("inventory") ||
    text.includes("inevntory") ||
    text.includes("inventry") ||
    text.includes("what items") ||
    text.includes("which items") ||
    text.includes("what products") ||
    text.includes("which products") ||
    text.includes("items do you") ||
    text.includes("products do you") ||
    text.includes("what do you sell") ||
    text.includes("what do you have")
  ) {
    return "catalogue";
  }
  if (
    text.includes("what is supplysphere") ||
    text.includes("about supplysphere") ||
    text.includes("who are you") ||
    text.includes("are you ai") ||
    text.includes("is there an ai") ||
    text.includes("is there any ai") ||
    text.includes("are you a bot") ||
    text.includes("are you human")
  ) {
    return "about";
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

// Find a product mentioned by name. Token/fuzzy match, so partial
// names work: "watercolour paint set" matches "Watercolour Paint
// Set 12", "copy" matches exercise books, "watercolor" works too.
const PRODUCT_SYNONYMS = {
  watercolor: "watercolour", colour: "watercolour", color: "watercolour",
  rang: "watercolour", copy: "exercise", copies: "exercise",
  kitab: "textbook", book: "textbook",
};
const PRODUCT_STOP = new Set([
  "available", "hai", "hain", "kya", "price", "rate", "kitne", "kitna",
  "ka", "ki", "ke", "stock", "moq", "pack", "packs", "set", "the", "a",
  "please", "chahiye", "milega", "batao", "bata", "do", "is", "in",
]);
function productTokens(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => PRODUCT_SYNONYMS[t] || t);
}
function scoreProduct(text, product) {
  const query = productTokens(text).filter((t) => !PRODUCT_STOP.has(t));
  if (!query.length) return 0;
  const nameTokens = productTokens(product.name);
  let score = 0;
  for (const t of query) {
    if (nameTokens.includes(t)) score += 2;
    else if (nameTokens.some((n) => n.startsWith(t) || t.startsWith(n))) score += 1;
  }
  // Require at least half the meaningful query tokens to match.
  return score >= Math.max(2, query.length) ? score : 0;
}
async function findProduct(text) {
  const products = await Product.find({ isActive: true }).select(
    "name category packSize pricePerPack stock moq"
  );
  const lower = text.toLowerCase();
  const exact = products.find((p) => lower.includes(p.name.toLowerCase()));
  if (exact) return exact;
  let best = null, bestScore = 0;
  for (const p of products) {
    const s = scoreProduct(text, p);
    if (s > bestScore) { best = p; bestScore = s; }
  }
  return best;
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
  if (intent === "payment-info") {
    return {
      reply:
        "Payment methods: PayFast online (debit/credit card, JazzCash wallet, Easypaisa wallet or bank account), manual JazzCash / Easypaisa / bank transfer (submit your transaction ID and the supplier verifies it), or Cash on Delivery. Bulk discount is automatic at checkout: 50+ total packs = 5% off, 100+ total packs = 10% off.",
      handover: false,
    };
  }
  if (intent === "about") {
    return {
      reply:
        "Yes — I am the SupplySphere AI support assistant. SupplySphere is a wholesale stationery ordering portal where approved business buyers order stationery in bulk packs. Ask me about our catalogue, stock, minimum order quantities, delivery or your orders.",
      handover: false,
    };
  }
  if (intent === "catalogue") {
    const products = await Product.find({ isActive: true })
      .select("name category packSize stock moq")
      .limit(30);
    if (products.length === 0) {
      return { reply: "Our catalogue is empty right now.", handover: false };
    }
    const lines = products.map(
      (p) =>
        `- ${p.name} (${p.category}): pack of ${p.packSize}, ${p.stock} packs in stock, minimum order ${p.moq} packs`
    );
    return {
      reply: `Here is what we currently have in our catalogue:\n${lines.join("\n")}`,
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
  if (intent === "order-count") {
    if (!user) {
      return {
        reply: "Please log in first so I can look up your orders, then ask again.",
        handover: false,
      };
    }
    const [total, delivered, pending] = await Promise.all([
      Order.countDocuments({ buyer: user._id }),
      Order.countDocuments({ buyer: user._id, status: "delivered" }),
      Order.countDocuments({ buyer: user._id, status: "pending" }),
    ]);
    return {
      reply: `You have ${total} orders in total (${delivered} delivered, ${pending} pending). You can see them all on your Orders page.`,
      handover: false,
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
//
// REALTIME ACCESS: every chat message rebuilds this context fresh
// from MongoDB — the full live catalogue (stock, MOQ, pack size,
// description, and price for approved buyers), category counts, and
// (when logged in) the buyer's own orders with items, invoices and
// payments. Plus the site's fixed rules (approval, bulk discount,
// payment methods, delivery flow) so the AI can explain the whole
// site, not just products. Prices stay hidden until approval, same
// rule as routes/products.js.
async function ollamaAnswer(message, user) {
  const approved = Boolean(user && user.status === "approved");
  const products = await Product.find({ isActive: true })
    .select("name category description packSize pricePerPack stock moq")
    .limit(50);
  const catalogue = products
    .map((p) => {
      const price = approved
        ? `price PKR ${p.pricePerPack} per pack`
        : "price hidden until account approval";
      const stockNote =
        p.stock <= 0 ? "OUT OF STOCK" : `stock ${p.stock} packs`;
      const desc = p.description ? ` — ${p.description}` : "";
      return `- ${p.name} (${p.category}): pack of ${p.packSize}, ${stockNote}, MOQ ${p.moq} packs, ${price}${desc}`;
    })
    .join("\n");
  const categoryCounts = {};
  for (const p of products) {
    categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
  }
  const categories = Object.entries(categoryCounts)
    .map(([name, count]) => `${name}: ${count} products`)
    .join(", ");

  let buyerFacts =
    "The visitor is NOT logged in. They can browse the catalogue, but " +
    "wholesale prices, ordering, order tracking and invoices need a " +
    "registered business account that a supplier approves. Guide them " +
    "to /register, then /login.";
  if (user) {
    const [orders, invoices, payments, totalOrders, totalInvoices] = await Promise.all([
      Order.find({ buyer: user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate("items.product", "name"),
      Invoice.find({ buyer: user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select("invoiceNumber amount status dueAt"),
      Payment.find({ buyer: user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select("amount method status createdAt"),
      Order.countDocuments({ buyer: user._id }),
      Invoice.countDocuments({ buyer: user._id }),
    ]);
    const orderLines = orders.length
      ? orders
          .map((o) => {
            const items = (o.items || [])
              .map(
                (i) =>
                  `${i.product && i.product.name ? i.product.name : "item"} x${i.qtyPacks} packs`
              )
              .join(", ");
            return `- Order ${o._id} (${o.createdAt ? o.createdAt.toDateString() : ""}): ${o.status}, payment ${o.paymentStatus} via ${o.paymentMethod || "not chosen"}, total PKR ${o.total}, items: ${items}`;
          })
          .join("\n")
      : "No orders yet.";
    const invoiceLines = invoices.length
      ? invoices
          .map(
            (inv) =>
              `- Invoice ${inv.invoiceNumber}: PKR ${inv.amount}, ${inv.status}, due ${inv.dueAt ? inv.dueAt.toDateString() : "—"}`
          )
          .join("\n")
      : "No invoices yet.";
    const paymentLines = payments.length
      ? payments
          .map(
            (pay) =>
              `- PKR ${pay.amount} via ${pay.method}, ${pay.status}`
          )
          .join("\n")
      : "No payments yet.";
    buyerFacts =
      `Logged in as ${user.name || "buyer"}` +
      `${user.businessName ? ` (${user.businessName})` : ""}, ` +
      `role ${user.role}, account status ${user.status}` +
      `${approved ? " — wholesale prices ARE visible to them" : " — wholesale prices are NOT visible until a supplier approves the account"}.\n` +
      `They have ${totalOrders} orders in total and ${totalInvoices} invoices in total. The lists below show only the most recent 5 of each — never report 5 as the total.\n` +
      `Their recent orders (their purchases, not inventory):\n${orderLines}\n` +
      `Their invoices:\n${invoiceLines}\n` +
      `Their payments:\n${paymentLines}`;
  }

  const now = new Date().toLocaleString("en-GB", {
    timeZone: "Asia/Karachi",
  });
  const system =
    "You are the SupplySphere AI customer support assistant. You ARE " +
    "an AI assistant; if asked, say so proudly. Answer briefly, " +
    "helpfully and in English. Current date/time in Pakistan: " +
    now +
    ".\n\n" +
    "ABOUT SUPPLYSPHERE (https://ss.labthrust.com): a wholesale " +
    "stationery ordering portal based in Lahore, Pakistan, for " +
    "businesses, schools and offices buying stationery in bulk packs. " +
    "Support: support@supplysphere.com, Mon-Sat 9 AM - 6 PM.\n" +
    "HOW IT WORKS: 1) Register a business account at /register (or " +
    "Continue with Google). 2) A supplier approves the account; only " +
    "then wholesale prices are visible and ordering is allowed. " +
    "3) Browse/search the catalogue at /catalogue, choose packs " +
    "(quantity picker respects MOQ and stock), checkout at /checkout. " +
    "4) Order flow: pending -> confirmed -> packed -> shipped -> " +
    "delivered (or cancelled). Track on /orders. WhatsApp messages " +
    "are sent when an order is confirmed, shipped and delivered. " +
    "5) An invoice is created automatically when an order is " +
    "confirmed; see /invoices.\n" +
    "BULK DISCOUNT (automatic at checkout, on total packs in the " +
    "order): 50+ packs = 5% off subtotal, 100+ packs = 10% off. " +
    "Under 50 packs: no discount.\n" +
    "PAYMENT METHODS: PayFast online (debit/credit card, JazzCash " +
    "wallet, Easypaisa wallet, bank account), manual JazzCash / " +
    "Easypaisa / bank transfer (buyer submits transaction ID, " +
    "supplier verifies), or Cash on Delivery. Stripe/PayPal are not " +
    "offered in Pakistan.\n" +
    "CATEGORIES: schoolbooks, exercise-books (copies), notebooks, " +
    "writing-materials, paper, filing, art-materials.\n\n" +
    "LIVE CATALOGUE (our inventory, checked just now; " +
    products.length +
    " products — " +
    categories +
    "):\n" +
    catalogue +
    "\n\n" +
    "The catalogue above is our inventory: items we sell. The buyer " +
    "section below is only this visitor's own account/purchases. " +
    "Never say we have no items because the buyer has no orders. " +
    "When asked what items/products we have, list from the catalogue. " +
    "When asked about stock/price/MOQ of an item, answer from the " +
    "catalogue line for that item. Use ONLY the facts here; never " +
    "invent a price, stock level, order status or delivery date. " +
    "If the answer is not in these facts, say you do not know and a " +
    "supplier will follow up.\n\nVISITOR/BUYER:\n" +
    buyerFacts;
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

module.exports = { answer, matchIntent, findProduct, scoreProduct };
