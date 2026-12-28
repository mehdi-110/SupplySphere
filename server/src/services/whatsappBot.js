// SupplySphere WhatsApp chatbot — inbound message handler.
//
// Buyers can browse the catalogue, build a cart, check out, see
// their orders, track an order, check invoices and cancel a pending
// order, all from WhatsApp. Slash commands (/menu, /cart, /cmd ...),
// plain words (menu, cart, orders ...) and menu numbers all work.
//
// Identity = the sender's phone number matched against User.phone
// (03xx / +923xx / 923xx all normalize the same). Prices and ordering
// are only for APPROVED buyers, exactly like the website. Unknown or
// pending numbers see product names without prices plus a register
// link. Supplier/admin numbers get their own summary, never buyer
// ordering.
//
// handleMessage(phone, text, send) is transport-agnostic: whatsapp.js
// passes the real sender, tests pass a mock. `send(text)` replies.

const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const Invoice = require("../models/Invoice");
const WhatsAppCart = require("../models/WhatsAppCart");
const { calculateBulkDiscount } = require("../utils/bulkDiscount");

const SITE = "https://ss.labthrust.com";
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const rateLimit = new Map(); // phone -> [timestamps]

const CMD_TEXT = [
  "⌨️ *SupplySphere Commands*",
  "━━━━━━━━━━━━━━━",
  "*/menu* — main menu kholo",
  "*/catalogue* — saari products dekho (prices sirf approved buyers ko)",
  "*/add 2 x 5* — product number 2 ke 5 packs cart mein dalo",
  "*/cart* — apna cart dekho",
  "*/remove 1* — cart se item number 1 hatao",
  "*/clear* — cart khaali karo",
  "*/checkout* — order book karo",
  "*/orders* — mere last 5 orders",
  "*/track* — order track karo (ya */track <order-id>*)",
  "*/invoice* — latest invoice ki detail",
  "*/cancel* — pending order cancel karo",
  "*/offers* — bulk discount offers (50+ packs 5%, 100+ packs 10%)",
  "*/payment* — payment methods ki maloomat",
  "*/support* — insaan se baat / help",
  "*/cmd* ya */help* — ye commands list",
  "",
  "Slash ke baghair bhi chalega: *menu, catalogue, cart, orders* likho, ya menu ka number bhejo.",
  "Catalogue ke baad sirf product ka number bhejo to us ki detail milegi.",
].join("\n");

function normalizePhone(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "92" + d.slice(1);
  else if (d.length === 10 && d.startsWith("3")) d = "92" + d;
  return d;
}
const rs = (n) => "Rs " + Number(n || 0).toLocaleString("en-PK");
function fmtDate(dt) {
  return new Date(dt).toLocaleString("en-PK", {
    timeZone: "Asia/Karachi", day: "2-digit", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}
const head = (t) => `🛒 *SupplySphere*\n━━━━━━━━━━━━━━━\n${t}`;

// Language: the user talks, we answer in the same language.
// en | roman_urdu | urdu. Explicit requests switch immediately
// and the preference is remembered in the session.
function detectLanguage(text, current) {
  const t = String(text || "");
  if (/[\u0600-\u06FF]/.test(t)) return "urdu";
  const lower = t.toLowerCase();
  if (/\b(english|angrezi)\b/.test(lower)) return "en";
  if (/\b(urdu|roman urdu)\b/.test(lower)) return "roman_urdu";
  const enWords = (lower.match(/\b(the|please|send|show|what|how|are|you|my|order|menu|price|available|want|need|thanks|thank|hello|hi|boss|is|in|to|for|me|can|could|would|check|track|where|when|give|tell)\b/g) || []).length;
  const ruWords = (lower.match(/\b(kesy|kaise|kahan|mera|meri|mujhe|chahiye|batao|bata|karo|kar|do|hai|hain|ho|kya|kitna|kitne|dal|bhejo|dikhao|wala|wali|bhai|yar|shukriya|salam|theek|abhi|phir|aur|nahi|han|aap|tum)\b/g) || []).length;
  if (enWords > ruWords && enWords >= 2) return "en";
  if (ruWords > enWords && ruWords >= 1) return "roman_urdu";
  if (enWords === 1 && ruWords === 0) return "en";
  return current || "roman_urdu";
}
const langOf = (session) => (session && session.language) || "roman_urdu";
// pick localized string: L(lang, english, roman_urdu, urdu?)
function L(lang, en, ru, ur) {
  if (lang === "en") return en;
  if (lang === "urdu") return ur || ru;
  return ru;
}

async function findUserByPhone(phone) {
  const users = await User.find({ phone: { $nin: ["", null] } }).sort({ createdAt: 1 });
  const matches = users.filter((u) => normalizePhone(u.phone) === phone);
  return matches.find((u) => u.role === "buyer" && u.status === "approved") || matches[0] || null;
}
const isApprovedBuyer = (u) => u && u.role === "buyer" && u.status === "approved";

async function getSession(phone, user) {
  let s = await WhatsAppCart.findOne({ phone });
  if (!s) s = await WhatsAppCart.create({ phone, user: user ? user._id : null });
  if (Date.now() - new Date(s.lastMessageAt).getTime() > SESSION_TIMEOUT_MS && s.step !== "menu") {
    s.step = "menu"; s.stepData = {};
  }
  s.user = user ? user._id : null;
  s.lastMessageAt = new Date();
  return s;
}
async function save(s) { if (s && typeof s.save === "function") { s.markModified("stepData"); await s.save(); } }

function menuText(user, lang, session) {
  lang = lang || "roman_urdu";
  const name = user ? (user.businessName || user.name) : null;
  const cartCount = session && session.items ? session.items.length : 0;
  const greet = name
    ? L(lang, `Assalam-o-Alaikum ${name}! 👋`, `Assalam-o-Alaikum ${name}! 👋`, `السلام علیکم ${name}! 👋`)
    : L(lang, "Assalam-o-Alaikum! 👋", "Assalam-o-Alaikum! 👋", "السلام علیکم! 👋");
  const intro = L(lang,
    "I am your SupplySphere assistant. Ask me anything in your own words, or pick a number:",
    "Main SupplySphere ka assistant hun. Apne alfaaz mein kuch bhi poocho, ya number chuno:",
    "میں سپلائی اسفیئر کا اسسٹنٹ ہوں۔ اپنے الفاظ میں کچھ بھی پوچھیں، یا نمبر چنیں:");
  const items = lang === "en" ? [
    "1️⃣ Catalogue — browse products", "2️⃣ Cart — my cart",
    "3️⃣ Checkout — place an order", "4️⃣ My Orders",
    "5️⃣ Track Order", "6️⃣ Invoice", "7️⃣ Offers — bulk discount",
    "8️⃣ Payment info", "9️⃣ Support — talk to a human",
    "0️⃣ Commands list (/cmd)"]
    : lang === "urdu" ? [
    "1️⃣ کیٹلاگ — پروڈکٹس دیکھیں", "2️⃣ کارٹ — میرا کارٹ",
    "3️⃣ چیک آؤٹ — آرڈر بک کریں", "4️⃣ میرے آرڈرز",
    "5️⃣ آرڈر ٹریک کریں", "6️⃣ انوائس", "7️⃣ آفرز — بلک ڈسکاؤنٹ",
    "8️⃣ پیمنٹ کی معلومات", "9️⃣ سپورٹ — انسان سے بات",
    "0️⃣ کمانڈز کی فہرست (/cmd)"]
    : [
    "1️⃣ Catalogue — products dekho", "2️⃣ Cart — mera cart",
    "3️⃣ Checkout — order book karo", "4️⃣ My Orders — mere orders",
    "5️⃣ Track Order", "6️⃣ Invoice", "7️⃣ Offers — bulk discount",
    "8️⃣ Payment info", "9️⃣ Support — insaan se baat",
    "0️⃣ Commands list (/cmd)"];
  const lines = [head(greet), intro, "", ...items];
  if (cartCount > 0 && isApprovedBuyer(user))
    lines.push("", L(lang,
      `🛒 You have ${cartCount} item(s) in your cart — say "checkout" whenever you are ready.`,
      `🛒 Cart mein ${cartCount} item hai — tayyar ho to "checkout" keh do.`,
      `🛒 کارٹ میں ${cartCount} آئٹم ہے — تیار ہوں تو "checkout" کہہ دیں۔`));
  if (!user) lines.push("", L(lang,
    `📝 No account yet? Register here: ${SITE}/register\nPrices and ordering open up after approval.`,
    `📝 Account nahi hai? Register karo: ${SITE}/register\nApproval ke baad prices aur ordering khul jayegi.`,
    `📝 اکاؤنٹ نہیں ہے؟ رجسٹر کریں: ${SITE}/register\nمنظوری کے بعد قیمتیں اور آرڈرنگ کھل جائے گی۔`));
  else if (user.role === "buyer" && user.status !== "approved")
    lines.push("", L(lang,
      `⏳ Your account is *${user.status}* right now. Prices and ordering open after approval.`,
      `⏳ Tumhara account abhi *${user.status}* hai. Approval ke baad prices aur ordering khul jayegi.`));
  return lines.join("\n");
}

function cmdText(lang) {
  if (lang !== "en") return CMD_TEXT;
  return [
    "⌨️ *SupplySphere Commands*", "━━━━━━━━━━━━━━━",
    "*/menu* — open the main menu",
    "*/catalogue* — browse all products (prices for approved buyers)",
    "*/add 2 x 5* — add 5 packs of product 2 to your cart",
    "*/cart* — view your cart",
    "*/remove 1* — remove cart item 1",
    "*/clear* — empty your cart",
    "*/checkout* — place your order",
    "*/orders* — your last 5 orders",
    "*/track* — track an order (or */track <order-id>*)",
    "*/invoice* — latest invoice details",
    "*/cancel* — cancel a pending order",
    "*/offers* — bulk discounts (50+ packs 5%, 100+ packs 10%)",
    "*/payment* — payment methods",
    "*/support* — talk to a human",
    "*/cmd* or */help* — this commands list", "",
    "No slash needed: just write *menu, catalogue, cart, orders* in your own words, or send a menu number.",
  ].join("\n");
}

async function catalogue(session, user, send) {
  const products = await Product.find({ isActive: true }).sort({ createdAt: 1 });
  session.lastCatalogue = products.map((p) => p._id);
  session.step = "catalogue";
  const showPrices = isApprovedBuyer(user);
  const lang = langOf(session);
  const lines = [head(L(lang, "📦 *Catalogue*", "📦 *Catalogue*", "📦 *کیٹلاگ*")), ""];
  products.forEach((p, i) => {
    lines.push(`*${i + 1}.* ${p.name}`);
    lines.push(`   Pack: ${p.packSize} units • MOQ: ${p.moq} packs • Stock: ${p.stock} packs` +
      (showPrices ? ` • *${rs(p.pricePerPack)}/pack*` : ""));
  });
  lines.push("");
  if (showPrices) lines.push(L(lang, "Send a product number for details.", "Detail ke liye product ka number bhejo.", "تفصیل کے لیے پروڈکٹ کا نمبر بھیجیں۔"),
    L(lang, "To add to cart: */add <number> x <packs>* (e.g. /add 2 x 5)", "Cart mein dalne ke liye: */add <number> x <packs>*  (maslan /add 2 x 5)"));
  else lines.push(L(lang, "🔒 Prices are visible to approved buyers only.", "🔒 Prices sirf approved buyers ko dikhti hain.", "🔒 قیمتیں صرف منظور شدہ خریداروں کو نظر آتی ہیں۔"), `Register: ${SITE}/register`);
  await save(session);
  await send(lines.join("\n"));
}

async function productDetail(session, user, idx, send) {
  const id = session.lastCatalogue[idx - 1];
  if (!id) return send("Ye number catalogue mein nahi hai. */catalogue* likho.");
  const p = await Product.findById(id).populate("supplier", "name businessName");
  if (!p) return send("Product nahi mila. */catalogue* likho.");
  const lines = [head(`📦 *${p.name}*`), ""];
  if (p.description) lines.push(p.description, "");
  lines.push(`Pack size: ${p.packSize} units`, `MOQ: ${p.moq} packs`, `Stock: ${p.stock} packs`);
  if (p.supplier) lines.push(`Supplier: ${p.supplier.businessName || p.supplier.name}`);
  if (isApprovedBuyer(user)) {
    lines.push(`*Price: ${rs(p.pricePerPack)} per pack*`, "",
      `Cart mein dalo: */add ${idx} x <packs>*`, "Ya sirf packs ki tadaad likho, maslan *10*");
    session.step = "await_qty"; session.stepData = { productIdx: idx };
  } else lines.push("", "🔒 Price approved buyers ke liye hai.", `Register: ${SITE}/register`);
  await save(session);
  await send(lines.join("\n"));
}

async function cartLines(session) {
  const items = [];
  let subtotal = 0, totalPacks = 0;
  for (const it of session.items) {
    const p = await Product.findById(it.product);
    if (!p) continue;
    items.push({ p, qty: it.qtyPacks, lineTotal: p.pricePerPack * it.qtyPacks });
    subtotal += p.pricePerPack * it.qtyPacks; totalPacks += it.qtyPacks;
  }
  const { rate, discount } = calculateBulkDiscount(subtotal, totalPacks);
  return { items, subtotal, totalPacks, rate, discount, total: subtotal - discount };
}

async function showCart(session, user, send) {
  if (!isApprovedBuyer(user)) return send(needBuyer(user, langOf(session)));
  const c = await cartLines(session);
  const lang = langOf(session);
  if (!c.items.length) return send(head(L(lang, "🛒 Your cart is empty.\nBrowse */catalogue*, add with */add 1 x 5*.", "🛒 Cart khaali hai.\n*/catalogue* se products dekho, */add 1 x 5* se dalo.", "🛒 کارٹ خالی ہے۔")));
  const lines = [head(L(lang, "🛒 *My Cart*", "🛒 *Mera Cart*", "🛒 *میرا کارٹ*")), ""];
  c.items.forEach((it, i) => lines.push(`*${i + 1}.* ${it.p.name} — ${it.qty} packs × ${rs(it.p.pricePerPack)} = *${rs(it.lineTotal)}*`));
  lines.push("", `Subtotal: ${rs(c.subtotal)}`);
  if (c.discount > 0) lines.push(`Bulk discount (${c.rate * 100}%): −${rs(c.discount)} 🎉`);
  else if (c.totalPacks < 50) lines.push(`💡 ${50 - c.totalPacks} packs aur dalo to 5% bulk discount milega.`);
  lines.push(`*Total: ${rs(c.total)}*`, "", L(lang, "*/checkout* to place the order • */remove <number>* • */clear*", "*/checkout* order book karo • */remove <number>* item hatao • */clear* cart khaali"));
  session.step = "menu"; await save(session);
  await send(lines.join("\n"));
}

function needBuyer(user, lang) {
  lang = lang || "roman_urdu";
  if (!user) return head(L(lang,
    `🔒 This is for registered buyers only.\nRegister here: ${SITE}/register\nAfter approval you can order from this same number.`,
    `🔒 Ye sirf registered buyers ke liye hai.\nRegister karo: ${SITE}/register\nApproval ke baad isi number se order kar sakoge.`));
  if (user.role !== "buyer") return head(L(lang, "This feature is for buyer accounts.", "Ye feature buyer accounts ke liye hai."));
  return head(L(lang,
    `⏳ Your account is *${user.status}* right now. Ordering opens after approval.`,
    `⏳ Tumhara account abhi *${user.status}* hai. Approval ke baad ordering khul jayegi.`));
}

async function addToCart(session, user, idx, qty, send) {
  if (!isApprovedBuyer(user)) return send(needBuyer(user, langOf(session)));
  if (!session.lastCatalogue.length) {
    const products = await Product.find({ isActive: true }).sort({ createdAt: 1 });
    session.lastCatalogue = products.map((p) => p._id);
  }
  const id = session.lastCatalogue[idx - 1];
  if (!id) return send("Ye product number ghalat hai. */catalogue* dekho.");
  const p = await Product.findById(id);
  if (!p || !p.isActive) return send("Product available nahi hai.");
  if (!Number.isInteger(qty) || qty < 1) return send("Packs ki tadaad sahi likho, maslan */add 2 x 5*");
  if (qty < p.moq) return send(`⚠️ ${p.name} ka MOQ ${p.moq} packs hai. Kam se kam ${p.moq} packs dalo.`);
  const existing = session.items.find((i) => String(i.product) === String(p._id));
  const newQty = (existing ? existing.qtyPacks : 0) + qty;
  if (newQty > p.stock) return send(`⚠️ Sirf ${p.stock} packs stock mein hain. Cart mein pehle se ${existing ? existing.qtyPacks : 0} hain.`);
  if (existing) existing.qtyPacks = newQty;
  else session.items.push({ product: p._id, qtyPacks: qty });
  session.step = "menu"; await save(session);
  await send(L(langOf(session),
    `✅ Added *${p.name}* — ${qty} packs (total ${newQty} in cart).\nSay */cart* to review or */checkout* to order.`,
    `✅ *${p.name}* — ${qty} packs cart mein dal diye (kul ${newQty} packs).\n*/cart* dekho ya */checkout* karo.`));
}

async function startCheckout(session, user, send) {
  if (!isApprovedBuyer(user)) return send(needBuyer(user, langOf(session)));
  const c = await cartLines(session);
  if (!c.items.length) return send(head(L(langOf(session), "🛒 Your cart is empty — add something from */catalogue* first.", "🛒 Cart khaali hai, pehle */catalogue* se kuch dalo.")));
  session.step = "checkout_address"; session.stepData = {};
  await save(session);
  const addr = user.address || "";
  await send([head("🧾 *Checkout*"), "",
    ...c.items.map((it) => `• ${it.p.name} — ${it.qty} packs = ${rs(it.lineTotal)}`),
    "", `Subtotal: ${rs(c.subtotal)}`,
    ...(c.discount > 0 ? [`Bulk discount (${c.rate * 100}%): −${rs(c.discount)}`] : []),
    `*Total: ${rs(c.total)}*`, "",
    addr ? L(langOf(session),
        `📍 Delivery address (from your profile):\n${addr}\n\nReply *YES* if this is correct, or type a new address.`,
        `📍 Delivery address (profile se):\n${addr}\n\nYehi address theek hai to *YES* likho, warna naya address likh do.`)
         : L(langOf(session), "📍 Please type your delivery address:", "📍 Delivery address likh do:", "📍 ڈیلیوری کا پتہ لکھ دیں:")].join("\n"));
}

async function checkoutPayment(session, send) {
  session.step = "checkout_payment"; await save(session);
  await send([L(langOf(session), "💳 Choose a *payment method*, send the number:", "💳 *Payment method* chuno, number bhejo:", "💳 *پیمنٹ کا طریقہ* چنیں، نمبر بھیجیں:"), "",
    "1️⃣ Cash on Delivery (COD)", "2️⃣ JazzCash", "3️⃣ Easypaisa", "4️⃣ Bank Transfer"].join("\n"));
}

async function checkoutConfirm(session, user, send) {
  const c = await cartLines(session);
  session.step = "checkout_confirm"; await save(session);
  const labels = { cod: "Cash on Delivery", jazzcash: "JazzCash", easypaisa: "Easypaisa", "bank-transfer": "Bank Transfer" };
  await send([head("✅ *Order Confirm Karo*"), "",
    ...c.items.map((it) => `• ${it.p.name} — ${it.qty} packs = ${rs(it.lineTotal)}`),
    "", `Subtotal: ${rs(c.subtotal)}`,
    ...(c.discount > 0 ? [`Bulk discount: −${rs(c.discount)}`] : []),
    `*Total: ${rs(c.total)}*`,
    `📍 Address: ${session.stepData.address}`,
    `💳 Payment: ${labels[session.stepData.paymentMethod] || session.stepData.paymentMethod}`,
    "", L(langOf(session), "Reply *YES* to place the order, *NO* to stop.", "Order book karne ke liye *YES* likho, rokne ke liye *NO*.", "آرڈر بک کرنے کے لیے *YES* لکھیں، روکنے کے لیے *NO*۔")].join("\n"));
}

async function placeOrder(session, user, send) {
  const c = await cartLines(session);
  // Re-validate MOQ/stock at order time, same rules as web checkout.
  for (const it of c.items) {
    if (it.qty < it.p.moq) { session.step = "menu"; await save(session); return send(`⚠️ ${it.p.name} ka MOQ ${it.p.moq} packs hai. Cart theek karke dobara */checkout* karo.`); }
    if (it.qty > it.p.stock) { session.step = "menu"; await save(session); return send(`⚠️ ${it.p.name} ke sirf ${it.p.stock} packs bache hain. Cart theek karo.`); }
  }
  const order = await Order.create({
    buyer: user._id,
    items: c.items.map((it) => ({ product: it.p._id, qtyPacks: it.qty, pricePerPack: it.p.pricePerPack, lineTotal: it.lineTotal })),
    subtotal: c.subtotal, bulkDiscount: c.discount, total: c.total,
    paymentMethod: session.stepData.paymentMethod,
    shippingAddress: session.stepData.address || user.address || "",
  });
  session.items = []; session.step = "menu"; session.stepData = {};
  await save(session);
  // Same n8n event as web checkout (email + notifications), fire & forget.
  try {
    require("./n8n").postEvent("order.created", {
      orderId: String(order._id), buyerId: String(user._id), buyerEmail: user.email,
      buyerName: user.businessName || user.name, buyerPhone: user.phone || null,
      supplierNames: "", total: order.total, itemCount: c.items.length,
      paymentMethod: order.paymentMethod, source: "whatsapp",
    }).catch(() => {});
  } catch (e) { /* never fail the order */ }
  await send([head("🎉 *Order Book Ho Gaya!*"), "",
    `🧾 Order ID: *${order._id}*`, `💰 Total: *${rs(order.total)}*`,
    `📋 Status: *pending* — supplier confirm karega to yahin WhatsApp par khabar milegi.`,
    "", `🔗 Track: ${SITE}/orders/${order._id}`,
    "*/orders* se saare orders, */track* se status dekho."].join("\n"));
}

async function myOrders(user, send, lang) {
  if (!user || user.role !== "buyer") return send(needBuyer(user, lang));
  const orders = await Order.find({ buyer: user._id }).sort({ createdAt: -1 }).limit(5);
  if (!orders.length) return send(head("Abhi koi order nahi hai. */catalogue* se pehla order karo."));
  const lines = [head("🧾 *Mere Orders* (last 5)"), ""];
  orders.forEach((o, i) => lines.push(`*${i + 1}.* ${fmtDate(o.createdAt)}\n   Status: *${o.status}* • Total: ${rs(o.total)}\n   ID: ${o._id}`));
  lines.push("", "*/track* se kisi order ka status dekho.");
  await send(lines.join("\n"));
}

function timeline(o) {
  const flow = ["pending", "confirmed", "packed", "shipped", "delivered"];
  const icons = { pending: "🕐", confirmed: "✅", packed: "📦", shipped: "🚚", delivered: "🎉", cancelled: "❌" };
  if (o.status === "cancelled") return "❌ Order cancelled hai.";
  const at = flow.indexOf(o.status);
  return flow.map((s, i) => `${i <= at ? icons[s] : "⚪"} ${s}${i === at ? " ← abhi yahan hai" : ""}`).join("\n");
}

async function trackOrder(session, user, arg, send) {
  if (!user || user.role !== "buyer") return send(needBuyer(user, langOf(session)));
  let order = null;
  if (arg && /^[a-f0-9]{24}$/i.test(arg.trim())) {
    order = await Order.findOne({ _id: arg.trim(), buyer: user._id }).populate("items.product", "name");
    if (!order) return send("Ye order ID tumhare account par nahi mili.");
  } else {
    const orders = await Order.find({ buyer: user._id }).sort({ createdAt: -1 }).limit(5);
    if (!orders.length) return send(head("Abhi koi order nahi hai."));
    session.step = "track_pick";
    session.stepData = { orderIds: orders.map((o) => String(o._id)) };
    await save(session);
    const lines = [head("🚚 *Track Order* — number bhejo:"), ""];
    orders.forEach((o, i) => lines.push(`*${i + 1}.* ${fmtDate(o.createdAt)} • *${o.status}* • ${rs(o.total)}`));
    return send(lines.join("\n"));
  }
  await send([head("🚚 *Order Tracking*"), "", `🧾 ID: ${order._id}`,
    `📅 ${fmtDate(order.createdAt)}`, `💰 Total: ${rs(order.total)} • Payment: ${order.paymentStatus}`,
    ...order.items.map((it) => `• ${it.product ? it.product.name : "Product"} — ${it.qtyPacks} packs`),
    "", timeline(order), "", `🔗 ${SITE}/orders/${order._id}`].join("\n"));
}

async function latestInvoice(user, send, lang) {
  if (!user || user.role !== "buyer") return send(needBuyer(user, lang));
  const inv = await Invoice.findOne({ buyer: user._id }).sort({ createdAt: -1 });
  if (!inv) return send(head("Abhi koi invoice nahi hai. Invoice order confirm hone par banta hai."));
  await send([head("🧾 *Latest Invoice*"), "",
    `Invoice: *${inv.invoiceNumber}*`, `Amount: *${rs(inv.amount)}*`,
    `Status: *${inv.status === "paid" ? "PAID ✅" : inv.status.toUpperCase()}*`,
    `Issued: ${fmtDate(inv.issuedAt)}`, `Due date: ${fmtDate(inv.dueAt)}`,
    "", `🔗 ${SITE}/invoices`].join("\n"));
}

async function cancelFlow(session, user, send) {
  if (!user || user.role !== "buyer") return send(needBuyer(user, langOf(session)));
  const orders = await Order.find({ buyer: user._id, status: "pending" }).sort({ createdAt: -1 }).limit(5);
  if (!orders.length) return send(head("Cancel karne ke liye koi *pending* order nahi hai. Confirm ho chuka order cancel nahi hota, support se baat karo: */support*"));
  session.step = "cancel_pick";
  session.stepData = { orderIds: orders.map((o) => String(o._id)) };
  await save(session);
  const lines = [head("❌ *Order Cancel* — pending order ka number bhejo:"), ""];
  orders.forEach((o, i) => lines.push(`*${i + 1}.* ${fmtDate(o.createdAt)} • ${rs(o.total)} • ID: ${o._id}`));
  await send(lines.join("\n"));
}

async function supplierAdminSummary(user, send) {
  if (user.role === "supplier") {
    const pending = await Order.find({ status: "pending" }).sort({ createdAt: -1 }).limit(5).populate("buyer", "businessName name");
    const count = await Order.countDocuments({ status: "pending" });
    const lines = [head(`🏪 *Supplier Summary*`), "", `Pending orders: *${count}*`];
    pending.forEach((o) => lines.push(`• ${fmtDate(o.createdAt)} — ${o.buyer ? (o.buyer.businessName || o.buyer.name) : "Buyer"} — ${rs(o.total)}`));
    lines.push("", `Panel: ${SITE}/supplier`);
    return send(lines.join("\n"));
  }
  const [orders, buyers, pendingBuyers] = await Promise.all([
    Order.countDocuments(), User.countDocuments({ role: "buyer" }),
    User.countDocuments({ role: "buyer", status: "pending" }),
  ]);
  return send(head(`🛠️ *Admin Summary*\n\nTotal orders: *${orders}*\nBuyers: *${buyers}* (pending approval: *${pendingBuyers}*)\n\nPanel: ${SITE}/admin`));
}

// ---- Free-text understanding (Roman Urdu + English) ----
// Runs BEFORE the AI fallback: order/invoice/cart phrases and
// product-name searches are answered from the database, never by
// the model. Returns true when handled.
async function productSearch(session, user, lower, send) {
  const { scoreProduct } = require("./chatbot");
  const products = await Product.find({ isActive: true }).sort({ createdAt: 1 });
  const scored = products
    .map((p, i) => ({ p, idx: i + 1, score: scoreProduct(lower, p) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return false;
  session.lastCatalogue = products.map((p) => p._id);
  const top = scored[0];
  const close = scored.filter((x) => x.score >= top.score - 1);
  if (close.length > 1) {
    session.step = "catalogue";
    await save(session);
    const lines = [head("📦 *Ye products mile:*"), ""];
    close.slice(0, 4).forEach((x) => {
      lines.push(`*${x.idx}.* ${x.p.name} — Stock: ${x.p.stock} packs • MOQ: ${x.p.moq}` +
        (isApprovedBuyer(user) ? ` • *${rs(x.p.pricePerPack)}/pack*` : ""));
    });
    lines.push("", "Detail ke liye product ka number bhejo.");
    await send(lines.join("\n"));
    return true;
  }
  const p = top.p;
  const lines = [head(`📦 *${p.name}*`), ""];
  lines.push(p.stock > 0
    ? `✅ Han, available hai — *${p.stock} packs* stock mein hain.`
    : "❌ Abhi stock mein nahi hai.");
  lines.push(`Pack size: ${p.packSize} units`, `MOQ: ${p.moq} packs`);
  if (isApprovedBuyer(user)) {
    lines.push(`*Price: ${rs(p.pricePerPack)} per pack*`, "",
      `Cart mein dalo: */add ${top.idx} x <packs>*`,
      "Ya sirf packs ki tadaad likho, maslan *10*");
    session.step = "await_qty"; session.stepData = { productIdx: top.idx };
  } else {
    lines.push("", "🔒 Price approved buyers ke liye hai.", `Register: ${SITE}/register`);
    session.step = "catalogue";
  }
  await save(session);
  await send(lines.join("\n"));
  return true;
}

// ---- LLM agent (shared by WhatsApp + website chat) ----
// The local Ollama model understands ANY wording (Roman Urdu,
// English, mix) and decides ONE action as JSON. The backend then
// validates and executes it against the database — prices, stock,
// MOQ and order data always come from MongoDB, never from the
// model. Final order placement still needs explicit user YES in
// the checkout_confirm step.
const AGENT_ACTIONS = [
  "reply", "show_catalogue", "product_detail", "add_to_cart",
  "view_cart", "remove_item", "clear_cart", "checkout", "my_orders",
  "track", "invoice", "cancel", "offers", "payment", "support", "menu",
];

// Small models sometimes wrap JSON in code fences, add trailing
// text/commas, use single quotes, or invent an action name like
// "greeting". Repair what we can; a plain-text answer becomes a
// reply instead of a failure. Understanding stays with the model —
// this only fixes formatting.
const ACTION_ALIASES = {
  greeting: "reply", greet: "reply", small_talk: "reply", smalltalk: "reply",
  chat: "reply", answer: "reply", respond: "reply", none: "reply",
  catalogue: "show_catalogue", catalog: "show_catalogue", products: "show_catalogue",
  cart: "view_cart", orders: "my_orders", order_status: "track",
  bill: "invoice", help: "menu",
};

function parseAgentJson(raw) {
  if (!raw || typeof raw !== "string") return null;
  const text = raw.replace(/```(?:json)?/gi, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    let slice = text.slice(start, end + 1);
    const attempts = [
      slice,
      slice.replace(/,\s*([}\]])/g, "$1"),
      slice.replace(/'/g, '"').replace(/,\s*([}\]])/g, "$1"),
      slice.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')
        .replace(/,\s*([}\]])/g, "$1"),
    ];
    for (const a of attempts) {
      try {
        const obj = JSON.parse(a);
        if (!obj || typeof obj !== "object") continue;
        let action = String(obj.action || "").trim().toLowerCase();
        if (ACTION_ALIASES[action]) action = ACTION_ALIASES[action];
        const reply = typeof obj.reply === "string" ? obj.reply.trim().slice(0, 500) : "";
        if (!AGENT_ACTIONS.includes(action)) {
          // Unknown action but usable reply text: just say it.
          if (reply) return { action: "reply", params: {}, reply };
          continue;
        }
        return {
          action,
          params: obj.params && typeof obj.params === "object" ? obj.params : {},
          reply,
          language: ["en", "roman_urdu", "urdu"].includes(obj.language) ? obj.language : null,
        };
      } catch (e) { /* try next repair */ }
    }
  }
  // Plain text, no JSON: the model answered in words — use it as
  // the reply (sanitized) rather than failing the turn.
  const plain = text.replace(/[{}\[\]]/g, "").trim().slice(0, 500);
  if (plain && !/^(null|undefined)$/i.test(plain))
    return { action: "reply", params: {}, reply: plain, _plainText: true };
  return null;
}

async function agentContext(session, user) {
  const products = await Product.find({ isActive: true }).sort({ createdAt: 1 });
  session.lastCatalogue = products.map((p) => p._id);
  const approved = isApprovedBuyer(user);
  const catalogue = products.map((p, i) =>
    `${i + 1}. ${p.name} | pack ${p.packSize} units | MOQ ${p.moq} | stock ${p.stock} packs` +
    (approved ? ` | Rs ${p.pricePerPack}/pack` : " | price hidden")
  ).join("\n");
  const c = await cartLines(session);
  const cart = c.items.length
    ? c.items.map((it, i) => `${i + 1}. ${it.p.name} x ${it.qty} packs`).join("\n") +
      `\nCart total: Rs ${c.total} (${c.totalPacks} packs)`
    : "Cart khaali hai.";
  let ordersText = "Login nahi hai, orders nahi dikh sakte.";
  let invoiceText = "";
  if (user && user.role === "buyer") {
    const orders = await Order.find({ buyer: user._id }).sort({ createdAt: -1 }).limit(3);
    ordersText = orders.length
      ? orders.map((o, i) => `${i + 1}. ${fmtDate(o.createdAt)} status=${o.status} total=Rs ${o.total} id=${o._id}`).join("\n")
      : "Abhi koi order nahi.";
    const inv = await Invoice.findOne({ buyer: user._id }).sort({ createdAt: -1 });
    invoiceText = inv
      ? `Latest invoice ${inv.invoiceNumber}: Rs ${inv.amount}, ${inv.status}, due ${fmtDate(inv.dueAt)}`
      : "Abhi koi invoice nahi.";
  }
  const langPref = session.language || "roman_urdu";
  const who = !user
    ? "Visitor (login nahi). Prices aur ordering band hain, register ki taraf bhejo."
    : `${user.businessName || user.name}, role=${user.role}, status=${user.status}` +
      (approved ? " (approved buyer, prices dikh sakti hain)" : " (prices band hain)");
  let stepText = "Current step: " + (session.step || "menu");
  if (session.step === "await_qty" && session.stepData && session.stepData.productIdx) {
    const ap = products[session.stepData.productIdx - 1];
    if (ap) stepText += ". Abhi user ko isi product ki quantity batani thi: " +
      ap.name + " (product_index " + session.stepData.productIdx + "). " +
      "Agar user sirf quantity kahe (maslan '10 packs dal do') to add_to_cart isi product ka hoga.";
  }
  const history = (session.history || []).slice(-6)
    .map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.text}`).join("\n");
  return { products, catalogue, cart, ordersText, invoiceText, who, history, stepText, langPref };
}

function agentPrompt(ctx) {
  return [
    "Tum SupplySphere ke AI assistant ho. Wholesale stationery portal, Lahore. Tum ek samajhdar, dostana insaan ki tarah baat karte ho, rote hue jawab nahi dete.",
    "User Roman Urdu, English, Urdu script ya mix mein kuch bhi likh sakta hai. Matlab samjho, fixed words par mat jao.",
    "LANGUAGE: user jis language mein likhe, jawab bhi usi mein. English likhe to English, Roman Urdu likhe to Roman Urdu, Urdu script likhe to Urdu script. User language badalne ko kahe (maslan 'menu in english', 'urdu mein batao') to foran usi language mein jawab do. JSON mein language field lazmi do: en, roman_urdu ya urdu.",
    "Tumhe sirf ek JSON object dena hai, aur kuch nahi:",
    '{"action":"...","language":"en|roman_urdu|urdu","params":{...},"reply":"natural jawab user ki language mein"}',
    "Reply hamesha natural aur mukhtalif rakho, ek hi jumla bar bar mat dohrao. Buyer ko naam se bulao jab munasib ho. Jawab ke aakhir mein agla munasib qadam pesh karo (catalogue, cart, order track) jo us ki baat se jurta ho. Sirf 'main theek hun' par baat khatam mat karo.",
    "Actions: " + AGENT_ACTIONS.join(", "),
    "Params: product_detail/add_to_cart ke liye product_index (catalogue number) ya product_name, add_to_cart ke liye qty_packs (number). remove_item ke liye item_index (cart number). track/cancel ke liye order_index (recent orders number) agar user ne specific order kaha ho.",
    "Rules:",
    "- Prices/stock sirf neeche diye catalogue se. Khud se kuch invent mat karo.",
    "- User product ka naam le, available/price/stock pooche, ya sirf naam likhe to product_detail.",
    "- Cart mein dalne ko kahe to add_to_cart sahi product_index aur qty_packs ke sath. Qty na di ho to product_detail.",
    "- Order ki halat/kahan/kab pooche to track. Orders ki list maange to my_orders.",
    "- Bill/invoice/payment kitna dena pooche to invoice. Payment methods pooche to payment.",
    "- Order book/checkout kahe to checkout (final confirm backend lega).",
    "- Aam sawal/gupshup ho to reply action, jawab reply field mein.",
    "- Follow-up samjho: pichli baat cheet neeche hai, 'us ke 10 packs dal do' matlab pichla product.",
    "",
    "Examples:",
    'User: kahan h mera order -> {"action":"track","params":{},"reply":"Aap ke orders ka status ye hai:"}',
    'User: watercolour paint set available hai? -> {"action":"product_detail","params":{"product_name":"Watercolour Paint Set 12"},"reply":"Check kar ke batata hun:"}',
    'User: yar 10 packs exercise book ke dal do cart mein -> {"action":"add_to_cart","params":{"product_name":"Exercise Book","qty_packs":10},"reply":"Dal deta hun:"}',
    'User: mera bill kitna hai -> {"action":"invoice","params":{},"reply":"Aap ka latest invoice:"}',
    'User: assalamualaikum -> {"action":"reply","params":{},"reply":"Waalaikum assalam! Main SupplySphere assistant hun, catalogue, order ya cart, jo chahiye bata dein."}',
    'User: kesy ho -> {"action":"reply","language":"roman_urdu","params":{},"reply":"Alhamdulillah, main theek hun! Aap sunayein, catalogue dekhna hai, order karna hai ya apna order track karna hai? */menu* se options bhi mil jayenge."}',
    'User: how are you boss -> {"action":"reply","language":"en","params":{},"reply":"All good, thank you! How can I help you today — browse the catalogue, place an order, or check on an existing one?"}',
    'User: Please send menu in english -> {"action":"menu","language":"en","params":{},"reply":"Sure, here is the menu in English:"}',
    'User: ab urdu mein batao -> {"action":"menu","language":"roman_urdu","params":{},"reply":"Ji bilkul, ab Roman Urdu mein:"}',
    'User: shukriya -> {"action":"reply","params":{},"reply":"Bohat shukriya! Kuch aur chahiye ho to bata dein, main hazir hun."}',
    "Greeting, haal chaal, shukriya ya aam gupshup ho to hamesha action reply rakho aur reply field mein dostana jawab lazmi likho, khaali mat choro.",
    "",
    "User: " + ctx.who,
    "Catalogue:\n" + ctx.catalogue,
    "Cart:\n" + ctx.cart,
    "Recent orders:\n" + ctx.ordersText,
    ctx.invoiceText,
    "Bulk discount: 50+ packs 5% off, 100+ packs 10% off. Payment: COD, JazzCash, Easypaisa, Bank Transfer. Invoice order confirm par banta hai, 30 din due.",
    "User ki pasandeeda language abhi: " + ctx.langPref + " (user badalne ko kahe ya dusri language mein likhe to badal do)",
    ctx.stepText,
    ctx.history ? "Pichli baat cheet:\n" + ctx.history : "",
  ].join("\n");
}

async function decideAction(session, user, text) {
  const ollama = require("./ollama");
  const ctx = await agentContext(session, user);
  const system = agentPrompt(ctx);
  let raw = await ollama.generate(system, text,
    { json: true, numPredict: 220, temperature: 0.2, timeoutMs: 60000 });
  let decision = parseAgentJson(raw);
  if (!decision || (decision.action === "reply" && !decision.reply)) {
    console.error("Agent decision weak, retrying. Raw:",
      String(raw || "(null)").slice(0, 300));
    raw = await ollama.generate(
      system + "\nPichla jawab ghalat ya khaali tha. Sirf sahi JSON do, reply field mein jawab lazmi likho, koi aur text nahi.",
      text, { json: true, numPredict: 220, temperature: 0.1, timeoutMs: 60000 });
    const retry = parseAgentJson(raw);
    if (retry && (retry.action !== "reply" || retry.reply)) decision = retry;
    if (!decision || (decision.action === "reply" && !decision.reply)) {
      // The 1B model often returns {"action":"reply","params":{}}
      // with no reply text in JSON mode. Ask it in plain words —
      // still the model answering, just without the JSON wrapper.
      const plain = await ollama.generate(
        "Tum SupplySphere ke dostana AI assistant ho, wholesale stationery portal Lahore.\n" +
        "User ki baat ka seedha jawab do, USI language mein jis mein user ne likha (English to English, Roman Urdu to Roman Urdu, Urdu script to Urdu script), zyada se zyada 2 line. Jawab ke aakhir mein madad ki peshkash lazmi karo.\n" +
        "Misalein:\n" +
        "User: kesy ho\nAssistant: Alhamdulillah main theek hun! Aap sunayein, catalogue dekhna hai ya order track karna hai?\n" +
        "User: shukriya\nAssistant: Bohat shukriya! Kuch aur chahiye ho to bata dein, main hazir hun.\n" +
        "User: salam\nAssistant: Waalaikum assalam! Main SupplySphere assistant hun, bataein kya madad karun?\n" +
        "Price ya stock khud se mat banao. Sirf jawab likho, JSON nahi, list nahi.",
        text, { numPredict: 100, temperature: 0.3, timeoutMs: 40000 });
      if (plain && plain.trim())
        decision = { action: "reply", params: {}, reply: plain.trim().slice(0, 500) };
      else
        console.error("Agent decision failed after retry. Raw:",
          String(raw || "(null)").slice(0, 300));
    }
  }
  if (decision) decision._products = ctx.products;
  return decision;
}

function resolveProductIndex(session, products, params) {
  const { scoreProduct } = require("./chatbot");
  let idx = parseInt(params.product_index, 10);
  const name = params.product_name || params.product || "";
  if (name) {
    let best = null, bestScore = 0;
    products.forEach((p, i) => {
      const s = scoreProduct(String(name), p);
      if (s > bestScore) { bestScore = s; best = i + 1; }
    });
    if (best && bestScore > 0) {
      // Trust the name when the index points elsewhere.
      if (!idx || idx < 1 || idx > products.length ||
          scoreProduct(String(name), products[idx - 1]) < bestScore) idx = best;
    }
  }
  return idx >= 1 && idx <= products.length ? idx : null;
}

async function executeAction(session, user, decision, send) {
  if (decision.language) session.language = decision.language;
  const products = decision._products ||
    await Product.find({ isActive: true }).sort({ createdAt: 1 });
  session.lastCatalogue = products.map((p) => p._id);
  const params = decision.params || {};
  const say = async () => { if (decision.reply) await send(decision.reply); };
  switch (decision.action) {
    case "reply": {
      let text = decision.reply || L(langOf(session),
        "Sure — what would you like? Browse the catalogue, place an order, or track one?",
        "Ji, bataein kya chahiye? Catalogue, order ya tracking?");
      // Never end a chat with a bare one-liner: offer the next step.
      if (text.length < 70 && !/catalogue|menu|order|cart/i.test(text)) {
        const offers = [
          L(langOf(session), " Want me to show the catalogue, or check your latest order?", " Catalogue dikhaun ya aap ka latest order check karun?", " کیٹلاگ دکھاؤں یا آپ کا تازہ آرڈر چیک کروں؟"),
          L(langOf(session), " I can show products with prices, help you order, or track a delivery — just say the word.", " Products prices ke sath dikha sakta hun, order mein madad kar sakta hun, ya delivery track kar sakta hun — bas keh dein."),
          L(langOf(session), " Anything you need from the catalogue today?", " Aaj catalogue se kuch chahiye ho to bata dein."),
        ];
        text += offers[(session.history || []).length % offers.length];
      }
      return send(text);
    }
    case "menu":
      session.step = "menu"; await save(session);
      if (user && user.role !== "buyer") return supplierAdminSummary(user, send);
      return send(menuText(user, langOf(session), session));
    case "show_catalogue":
      return catalogue(session, user, send);
    case "product_detail": {
      const idx = resolveProductIndex(session, products, params);
      if (!idx) return catalogue(session, user, send);
      return productSearch(session, user, products[idx - 1].name.toLowerCase(), send);
    }
    case "add_to_cart": {
      const idx = resolveProductIndex(session, products, params);
      const qty = parseInt(params.qty_packs || params.qty || params.quantity, 10);
      if (!idx) return catalogue(session, user, send);
      if (!qty || qty < 1) return productSearch(session, user, products[idx - 1].name.toLowerCase(), send);
      return addToCart(session, user, idx, qty, send);
    }
    case "view_cart":
      return showCart(session, user, send);
    case "remove_item": {
      let idx = parseInt(params.item_index, 10);
      if ((!idx || !session.items[idx - 1]) && params.product_name) {
        const { scoreProduct } = require("./chatbot");
        let bestScore = 0;
        for (let i = 0; i < session.items.length; i++) {
          const p = await Product.findById(session.items[i].product);
          const s = p ? scoreProduct(String(params.product_name), p) : 0;
          if (s > bestScore) { bestScore = s; idx = i + 1; }
        }
      }
      if (!idx || !session.items[idx - 1])
        return send("Cart mein ye item nahi mila. */cart* dekho.");
      session.items.splice(idx - 1, 1); await save(session);
      return showCart(session, user, send);
    }
    case "clear_cart":
      session.items = []; session.step = "menu"; await save(session);
      return send("🛒 Cart khaali kar diya. */catalogue* se dobara shuru karo.");
    case "checkout":
      return startCheckout(session, user, send);
    case "my_orders":
      return myOrders(user, send, langOf(session));
    case "track": {
      const oi = parseInt(params.order_index, 10);
      if (oi >= 1 && user && user.role === "buyer") {
        const orders = await Order.find({ buyer: user._id }).sort({ createdAt: -1 }).limit(5);
        if (orders[oi - 1]) return trackOrder(session, user, String(orders[oi - 1]._id), send);
      }
      if (params.order_id) return trackOrder(session, user, String(params.order_id), send);
      return trackOrder(session, user, "", send);
    }
    case "invoice":
      return latestInvoice(user, send, langOf(session));
    case "cancel":
      return cancelFlow(session, user, send);
    case "offers":
      return send(head(L(langOf(session),
        "🎉 *Bulk Discount Offers*\n\n• 50+ packs: *5% OFF*\n• 100+ packs: *10% OFF*\n\nDiscount applies to total packs across all products and is added automatically in your cart.",
        "🎉 *Bulk Discount Offers*\n\n• 50+ packs par *5% OFF*\n• 100+ packs par *10% OFF*\n\nDiscount total packs par lagta hai, saari products mila kar, cart mein khud lag jata hai.")));
    case "payment":
      return send(head(L(langOf(session),
        "💳 *Payment Methods*\n\n• Cash on Delivery (COD)\n• JazzCash\n• Easypaisa\n• Bank Transfer\n\nThe invoice is created when your order is confirmed, with a 30-day due date. Say */invoice* to see the latest one.",
        "💳 *Payment Methods*\n\n• Cash on Delivery (COD)\n• JazzCash\n• Easypaisa\n• Bank Transfer\n\nInvoice order confirm hone par banta hai, 30 din ki due date ke sath. */invoice* se latest invoice dekho.")));
    case "support":
      return send(head(L(langOf(session),
        `🙋 *Support*\n\nTo talk to a human, open the chat on our website: ${SITE}\nOr just write your question here and the team will reply.\nMon–Sat, 9 AM – 6 PM • Lahore`,
        `🙋 *Support*\n\nInsaan se baat karne ke liye website par chat kholo: ${SITE}\nYa yahin apna sawal likh do, team jawab degi.\nMon–Sat, 9 AM – 6 PM • Lahore`)));
    default:
      await say();
      return send("*/menu* likho saare options ke liye.");
  }
}

// One natural-language turn through the model. `send` collects or
// delivers replies; returns the model's decision (for logging/tests).
async function handleAgentMessage(session, user, text, send, opts) {
  session.language = detectLanguage(text, session.language);
  const replies = [];
  const collect = async (t) => { replies.push(String(t)); await send(t); };
  if (await handleGuidedStep(session, user, text, collect)) {
    session.history = [
      ...(session.history || []),
      { role: "user", text: String(text).slice(0, 300) },
      { role: "assistant", text: replies.join(" ").slice(0, 300) },
    ].slice(-12);
    await save(session);
    return { action: "guided_step", params: {}, reply: "" };
  }
  let decision = null;
  let interim = null;
  if (opts && opts.interim) {
    interim = setTimeout(() => {
      send(L(langOf(session), "One moment, checking for you… ⏳", "Ek minute, check kar raha hun… ⏳", "ایک منٹ، چیک کر رہا ہوں… ⏳")).catch(() => {});
    }, 8000);
  }
  try {
    decision = await Promise.race([
      decideAction(session, user, text),
      new Promise((r) => setTimeout(() => r(null), 150000)),
    ]);
  } catch (e) {
    console.error("Agent error:", e.message);
    decision = null;
  } finally {
    if (interim) clearTimeout(interim);
  }
  if (!decision) {
    await collect(L(langOf(session),
      "I am here! 🙏 Something hiccuped — please write that again, or pick an option from */menu* (*/cmd* lists all commands).",
      "Ji, main hazir hun! 🙏 Thora sa masla ho gaya, dobara likh dein ya */menu* se option chun lein, */cmd* par saari commands hain."));
  } else {
    await executeAction(session, user, decision, collect);
  }
  session.history = [
    ...(session.history || []),
    { role: "user", text: String(text).slice(0, 300) },
    { role: "assistant", text: replies.join(" ").slice(0, 300) },
  ].slice(-12);
  await save(session);
  return decision;
}

// Guided multi-step flows (checkout address/payment/confirm,
// quantity, track/cancel picks). Shared by WhatsApp + web chat.
// Final order placement happens ONLY here, after explicit YES.
// Returns true when the message was consumed by a guided step.
async function handleGuidedStep(session, user, text, send) {
  const lower = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
  const word = lower.replace(/^\//, "").split(" ")[0];
  const globalCmds = ["menu", "cmd", "help", "commands", "catalogue", "catalog", "cart", "orders", "support"];
  if (globalCmds.includes(word)) return false;
  if (!user) return false;
  if ((session.step === "checkout_address" || session.step === "checkout_payment") &&
      /^(no|n|nahi|cancel|rok do|band karo)$/i.test(text)) {
    session.step = "menu"; session.stepData = {}; await save(session);
    await send("Order rok diya, cart waisa hi hai. */cart* dekho ya */menu*.");
    return true;
  }
  if (session.step === "checkout_address") {
    if (/^(yes|y|han|haan|theek|ok)$/i.test(text) && !user.address) {
      await send("Profile mein address nahi hai. Delivery address likh do:");
      return true;
    }
    session.stepData.address = /^(yes|y|han|haan|theek|ok)$/i.test(text) ? user.address : text;
    await save(session);
    await checkoutPayment(session, send);
    return true;
  }
  if (session.step === "checkout_payment") {
    const map = { "1": "cod", cod: "cod", cash: "cod", "2": "jazzcash", jazzcash: "jazzcash", "3": "easypaisa", easypaisa: "easypaisa", "4": "bank-transfer", bank: "bank-transfer" };
    const method = map[lower] || map[word];
    if (!method) {
      await send("Number bhejo: 1 COD, 2 JazzCash, 3 Easypaisa, 4 Bank Transfer");
      return true;
    }
    session.stepData.paymentMethod = method; await save(session);
    await checkoutConfirm(session, user, send);
    return true;
  }
  if (session.step === "checkout_confirm") {
    if (/^(yes|y|han|haan|confirm|ok)$/i.test(text)) {
      await placeOrder(session, user, send);
      return true;
    }
    if (/^(no|n|nahi|cancel)$/i.test(text)) {
      session.step = "menu"; session.stepData = {}; await save(session);
      await send("Order rok diya, cart waisa hi hai. */cart* dekho ya */menu*.");
      return true;
    }
    await send("*YES* likho order book karne ke liye, *NO* rokne ke liye.");
    return true;
  }
  if (session.step === "catalogue" && /^\d+$/.test(lower)) {
    await productDetail(session, user, parseInt(lower, 10), send);
    return true;
  }
  if (session.step === "await_qty") {
    if (/^(no|n|nahi|cancel|rok do)$/i.test(text)) {
      session.step = "menu"; session.stepData = {}; await save(session);
      await send("Theek hai, cart mein nahi dala. */menu*");
      return true;
    }
    // Quantity follow-up for the product just shown ("2 packs dal
    // do"), unless the user named a different product.
    const qm = lower.match(/(\d+)\s*(packs?|pack)?/);
    if (qm && !/[a-z]{4,}/.test(lower.replace(/packs?|dal|do|karo|please|bhai|yar/g, ""))) {
      await addToCart(session, user, session.stepData.productIdx, parseInt(qm[1], 10), send);
      return true;
    }
  }
  if (session.step === "track_pick" && /^\d+$/.test(lower)) {
    const id = (session.stepData.orderIds || [])[parseInt(lower, 10) - 1];
    session.step = "menu"; await save(session);
    if (!id) { await send("Ghalat number. */track* dobara likho."); return true; }
    await trackOrder(session, user, id, send);
    return true;
  }
  if (session.step === "cancel_pick" && /^\d+$/.test(lower)) {
    const id = (session.stepData.orderIds || [])[parseInt(lower, 10) - 1];
    if (!id) { await send("Ghalat number. */cancel* dobara likho."); return true; }
    session.step = "cancel_confirm"; session.stepData = { orderId: id }; await save(session);
    await send(`Order *${id}* cancel kar dun?\n*YES* likho cancel karne ke liye, *NO* rehne do.`);
    return true;
  }
  if (session.step === "cancel_confirm") {
    if (/^(yes|y|han|haan)$/i.test(text)) {
      const o = await Order.findOneAndUpdate(
        { _id: session.stepData.orderId, buyer: user._id, status: "pending" },
        { status: "cancelled" }, { new: true });
      session.step = "menu"; session.stepData = {}; await save(session);
      await send(o ? `❌ Order *${o._id}* cancel ho gaya.` : "Ye order ab pending nahi raha, cancel nahi ho saka.");
      return true;
    }
    session.step = "menu"; session.stepData = {}; await save(session);
    await send("Theek hai, order cancel nahi kiya. */menu*");
    return true;
  }
  return false;
}

async function handleMessage(rawPhone, rawText, send) {
  const phone = normalizePhone(rawPhone);
  const text = String(rawText || "").trim();
  if (!phone || !text) return;
  // Rate limit: 20 messages / minute / phone.
  const now = Date.now();
  const hits = (rateLimit.get(phone) || []).filter((t) => now - t < 60000);
  if (hits.length >= 20) return;
  hits.push(now); rateLimit.set(phone, hits);

  const user = await findUserByPhone(phone);
  const session = await getSession(phone, user);
  session.language = detectLanguage(text, session.language);
  const lower = text.toLowerCase().replace(/\s+/g, " ");
  const cmd = lower.startsWith("/") ? lower.slice(1) : lower;
  const [word, ...rest] = cmd.split(" ");
  const arg = rest.join(" ");

  if (await handleGuidedStep(session, user, text, send)) return;

  // Natural language (any wording) goes to the local AI model
  // agent. Slash commands, single-word commands and bare numbers
  // stay as instant shortcuts below.
  const exactCmds = ["hi", "hello", "salam", "assalam", "start", "menu", "cmd",
    "help", "commands", "command", "catalogue", "catalog", "products", "items",
    "cart", "basket", "add", "remove", "clear", "checkout", "order", "book",
    "orders", "myorders", "track", "tracking", "status", "invoice", "invoices",
    "bill", "cancel", "offers", "offer", "discount", "payment", "payments",
    "pay", "support", "human", "agent"];
  const argCmds = ["add", "remove", "clear", "track", "tracking", "cancel",
    "checkout", "book", "invoice", "invoices", "bill", "cart", "basket",
    "orders", "myorders", "catalogue", "catalog"];
  if (!lower.startsWith("/") && !/^\d+$/.test(lower) &&
      !argCmds.includes(word) &&
      !(exactCmds.includes(word) && !arg)) {
    await handleAgentMessage(session, user, text, send, { interim: true });
    return;
  }

  // Commands / plain words.
  switch (word) {
    case "hi": case "hello": case "salam": case "assalam": case "start": case "menu":
      session.step = "menu"; await save(session);
      if (user && user.role !== "buyer") return supplierAdminSummary(user, send);
      return send(menuText(user, langOf(session), session));
    case "cmd": case "help": case "commands": case "command":
      return send(cmdText(langOf(session)));
    case "catalogue": case "catalog": case "products": case "items":
      return catalogue(session, user, send);
    case "cart": case "basket":
      return showCart(session, user, send);
    case "add": {
      const m = arg.match(/^(\d+)\s*(?:x|×|\*)\s*(\d+)$/) || arg.match(/^(\d+)\s+(\d+)$/);
      if (!m) return send("Format: */add <product number> x <packs>*\nMaslan: /add 2 x 5\nProduct numbers */catalogue* mein hain.");
      return addToCart(session, user, parseInt(m[1], 10), parseInt(m[2], 10), send);
    }
    case "remove": {
      const idx = parseInt(arg, 10);
      if (!idx || !session.items[idx - 1]) return send("Format: */remove <cart item number>* — numbers */cart* mein hain.");
      session.items.splice(idx - 1, 1); await save(session);
      return showCart(session, user, send);
    }
    case "clear":
      session.items = []; session.step = "menu"; await save(session);
      return send("🛒 Cart khaali kar diya. */catalogue* se dobara shuru karo.");
    case "checkout": case "order": case "book":
      return startCheckout(session, user, send);
    case "orders": case "myorders":
      return myOrders(user, send, langOf(session));
    case "track": case "tracking": case "status":
      return trackOrder(session, user, arg, send);
    case "invoice": case "invoices": case "bill":
      return latestInvoice(user, send, langOf(session));
    case "cancel":
      return cancelFlow(session, user, send);
    case "offers": case "offer": case "discount":
      return send(head("🎉 *Bulk Discount Offers*\n\n• 50+ packs par *5% OFF*\n• 100+ packs par *10% OFF*\n\nDiscount total packs par lagta hai, saari products mila kar. Cart mein khud hi lag jata hai.\n*/catalogue* dekho."));
    case "payment": case "payments": case "pay":
      return send(head("💳 *Payment Methods*\n\n• Cash on Delivery (COD)\n• JazzCash\n• Easypaisa\n• Bank Transfer\n• PayFast (website par online)\n\nInvoice order confirm hone par banta hai, 30 din ki due date ke sath.\n*/invoice* se latest invoice dekho."));
    case "support": case "human": case "agent":
      return send(head(L(langOf(session),
        `🙋 *Support*\n\nTo talk to a human, open the chat on our website: ${SITE}\nOr just write your question here and the team will reply.\nMon–Sat, 9 AM – 6 PM • Lahore`,
        `🙋 *Support*\n\nInsaan se baat karne ke liye website par chat kholo: ${SITE}\nYa yahin apna sawal likh do, team jawab degi.\nMon–Sat, 9 AM – 6 PM • Lahore`)));
  }

  // Bare number: menu choice, or product detail right after catalogue.
  if (/^\d+$/.test(lower)) {
    const n = parseInt(lower, 10);
    if (session.step === "catalogue" && n >= 1 && n <= session.lastCatalogue.length)
      return productDetail(session, user, n, send);
    const menuMap = { 1: "catalogue", 2: "cart", 3: "checkout", 4: "orders", 5: "track", 6: "invoice", 7: "offers", 8: "payment", 9: "support", 0: "cmd" };
    if (menuMap[n]) return handleMessage(phone, "/" + menuMap[n], send);
  }

  // Anything else (e.g. command word with odd args) -> AI agent.
  await handleAgentMessage(session, user, text, send, { interim: true });
}

module.exports = { handleMessage, handleAgentMessage, handleGuidedStep, decideAction, executeAction, CMD_TEXT, normalizePhone, menuText, cmdText, detectLanguage };
