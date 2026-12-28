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

async function findUserByPhone(phone) {
  const users = await User.find({ phone: { $nin: ["", null] } });
  return users.find((u) => normalizePhone(u.phone) === phone) || null;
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
async function save(s) { s.markModified("stepData"); await s.save(); }

function menuText(user) {
  const name = user ? (user.businessName || user.name) : null;
  const lines = [head(name ? `Assalam-o-Alaikum ${name}! 👋` : "Assalam-o-Alaikum! 👋"),
    "Main SupplySphere ka WhatsApp assistant hun. Number bhejo ya command likho:", "",
    "1️⃣ Catalogue — products dekho",
    "2️⃣ Cart — mera cart",
    "3️⃣ Checkout — order book karo",
    "4️⃣ My Orders — mere orders",
    "5️⃣ Track Order",
    "6️⃣ Invoice",
    "7️⃣ Offers — bulk discount",
    "8️⃣ Payment info",
    "9️⃣ Support — insaan se baat",
    "0️⃣ Commands list (/cmd)"];
  if (!user) lines.push("", `📝 Account nahi hai? Register karo: ${SITE}/register`, "Approval ke baad prices aur ordering khul jayegi.");
  else if (user.role === "buyer" && user.status !== "approved")
    lines.push("", `⏳ Tumhara account abhi *${user.status}* hai. Approval ke baad prices aur ordering khul jayegi.`);
  return lines.join("\n");
}

async function catalogue(session, user, send) {
  const products = await Product.find({ isActive: true }).sort({ createdAt: 1 });
  session.lastCatalogue = products.map((p) => p._id);
  session.step = "catalogue";
  const showPrices = isApprovedBuyer(user);
  const lines = [head("📦 *Catalogue*"), ""];
  products.forEach((p, i) => {
    lines.push(`*${i + 1}.* ${p.name}`);
    lines.push(`   Pack: ${p.packSize} units • MOQ: ${p.moq} packs • Stock: ${p.stock} packs` +
      (showPrices ? ` • *${rs(p.pricePerPack)}/pack*` : ""));
  });
  lines.push("");
  if (showPrices) lines.push("Detail ke liye product ka number bhejo.", "Cart mein dalne ke liye: */add <number> x <packs>*  (maslan /add 2 x 5)");
  else lines.push("🔒 Prices sirf approved buyers ko dikhti hain.", `Register: ${SITE}/register`);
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
  if (!isApprovedBuyer(user)) return send(needBuyer(user));
  const c = await cartLines(session);
  if (!c.items.length) return send(head("🛒 Cart khaali hai.\n*/catalogue* se products dekho, */add 1 x 5* se dalo."));
  const lines = [head("🛒 *Mera Cart*"), ""];
  c.items.forEach((it, i) => lines.push(`*${i + 1}.* ${it.p.name} — ${it.qty} packs × ${rs(it.p.pricePerPack)} = *${rs(it.lineTotal)}*`));
  lines.push("", `Subtotal: ${rs(c.subtotal)}`);
  if (c.discount > 0) lines.push(`Bulk discount (${c.rate * 100}%): −${rs(c.discount)} 🎉`);
  else if (c.totalPacks < 50) lines.push(`💡 ${50 - c.totalPacks} packs aur dalo to 5% bulk discount milega.`);
  lines.push(`*Total: ${rs(c.total)}*`, "", "*/checkout* order book karo • */remove <number>* item hatao • */clear* cart khaali");
  session.step = "menu"; await save(session);
  await send(lines.join("\n"));
}

function needBuyer(user) {
  if (!user) return head(`🔒 Ye sirf registered buyers ke liye hai.\nRegister karo: ${SITE}/register\nApproval ke baad isi number se order kar sakoge.`);
  if (user.role !== "buyer") return head("Ye feature buyer accounts ke liye hai.");
  return head(`⏳ Tumhara account abhi *${user.status}* hai. Approval ke baad ordering khul jayegi.`);
}

async function addToCart(session, user, idx, qty, send) {
  if (!isApprovedBuyer(user)) return send(needBuyer(user));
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
  await send(`✅ *${p.name}* — ${qty} packs cart mein dal diye (kul ${newQty} packs).\n*/cart* dekho ya */checkout* karo.`);
}

async function startCheckout(session, user, send) {
  if (!isApprovedBuyer(user)) return send(needBuyer(user));
  const c = await cartLines(session);
  if (!c.items.length) return send(head("🛒 Cart khaali hai, pehle */catalogue* se kuch dalo."));
  session.step = "checkout_address"; session.stepData = {};
  await save(session);
  const addr = user.address || "";
  await send([head("🧾 *Checkout*"), "",
    ...c.items.map((it) => `• ${it.p.name} — ${it.qty} packs = ${rs(it.lineTotal)}`),
    "", `Subtotal: ${rs(c.subtotal)}`,
    ...(c.discount > 0 ? [`Bulk discount (${c.rate * 100}%): −${rs(c.discount)}`] : []),
    `*Total: ${rs(c.total)}*`, "",
    addr ? `📍 Delivery address (profile se):\n${addr}\n\nYehi address theek hai to *YES* likho, warna naya address likh do.`
         : "📍 Delivery address likh do:"].join("\n"));
}

async function checkoutPayment(session, send) {
  session.step = "checkout_payment"; await save(session);
  await send(["💳 *Payment method* chuno, number bhejo:", "",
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
    "", "Order book karne ke liye *YES* likho, rokne ke liye *NO*."].join("\n"));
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

async function myOrders(user, send) {
  if (!user || user.role !== "buyer") return send(needBuyer(user));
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
  if (!user || user.role !== "buyer") return send(needBuyer(user));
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

async function latestInvoice(user, send) {
  if (!user || user.role !== "buyer") return send(needBuyer(user));
  const inv = await Invoice.findOne({ buyer: user._id }).sort({ createdAt: -1 });
  if (!inv) return send(head("Abhi koi invoice nahi hai. Invoice order confirm hone par banta hai."));
  await send([head("🧾 *Latest Invoice*"), "",
    `Invoice: *${inv.invoiceNumber}*`, `Amount: *${rs(inv.amount)}*`,
    `Status: *${inv.status === "paid" ? "PAID ✅" : inv.status.toUpperCase()}*`,
    `Issued: ${fmtDate(inv.issuedAt)}`, `Due date: ${fmtDate(inv.dueAt)}`,
    "", `🔗 ${SITE}/invoices`].join("\n"));
}

async function cancelFlow(session, user, send) {
  if (!user || user.role !== "buyer") return send(needBuyer(user));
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
  const lower = text.toLowerCase().replace(/\s+/g, " ");
  const cmd = lower.startsWith("/") ? lower.slice(1) : lower;
  const [word, ...rest] = cmd.split(" ");
  const arg = rest.join(" ");

  // Guided steps first (but global commands always escape).
  const globalCmds = ["menu", "cmd", "help", "commands", "catalogue", "catalog", "cart", "orders", "support"];
  if (!globalCmds.includes(word)) {
    if (session.step === "checkout_address") {
      if (/^(yes|y|han|haan|theek|ok)$/i.test(text) && !user.address)
        return send("Profile mein address nahi hai. Delivery address likh do:");
      session.stepData.address = /^(yes|y|han|haan|theek|ok)$/i.test(text) ? user.address : text;
      await save(session);
      return checkoutPayment(session, send);
    }
    if (session.step === "checkout_payment") {
      const map = { "1": "cod", cod: "cod", cash: "cod", "2": "jazzcash", jazzcash: "jazzcash", "3": "easypaisa", easypaisa: "easypaisa", "4": "bank-transfer", bank: "bank-transfer" };
      const method = map[lower] || map[word];
      if (!method) return send("Number bhejo: 1 COD, 2 JazzCash, 3 Easypaisa, 4 Bank Transfer");
      session.stepData.paymentMethod = method; await save(session);
      return checkoutConfirm(session, user, send);
    }
    if (session.step === "checkout_confirm") {
      if (/^(yes|y|han|haan|confirm|ok)$/i.test(text)) return placeOrder(session, user, send);
      if (/^(no|n|nahi|cancel)$/i.test(text)) {
        session.step = "menu"; session.stepData = {}; await save(session);
        return send("Order rok diya, cart waisa hi hai. */cart* dekho ya */menu*.");
      }
      return send("*YES* likho order book karne ke liye, *NO* rokne ke liye.");
    }
    if (session.step === "await_qty" && /^\d+$/.test(lower)) {
      return addToCart(session, user, session.stepData.productIdx, parseInt(lower, 10), send);
    }
    if (session.step === "track_pick" && /^\d+$/.test(lower)) {
      const id = (session.stepData.orderIds || [])[parseInt(lower, 10) - 1];
      session.step = "menu"; await save(session);
      if (!id) return send("Ghalat number. */track* dobara likho.");
      return trackOrder(session, user, id, send);
    }
    if (session.step === "cancel_pick" && /^\d+$/.test(lower)) {
      const id = (session.stepData.orderIds || [])[parseInt(lower, 10) - 1];
      if (!id) return send("Ghalat number. */cancel* dobara likho.");
      session.step = "cancel_confirm"; session.stepData = { orderId: id }; await save(session);
      return send(`Order *${id}* cancel kar dun?\n*YES* likho cancel karne ke liye, *NO* rehne do.`);
    }
    if (session.step === "cancel_confirm") {
      if (/^(yes|y|han|haan)$/i.test(text)) {
        const o = await Order.findOneAndUpdate(
          { _id: session.stepData.orderId, buyer: user._id, status: "pending" },
          { status: "cancelled" }, { new: true });
        session.step = "menu"; session.stepData = {}; await save(session);
        return send(o ? `❌ Order *${o._id}* cancel ho gaya.` : "Ye order ab pending nahi raha, cancel nahi ho saka.");
      }
      session.step = "menu"; session.stepData = {}; await save(session);
      return send("Theek hai, order cancel nahi kiya. */menu*");
    }
  }

  // Commands / plain words.
  switch (word) {
    case "hi": case "hello": case "salam": case "assalam": case "start": case "menu":
      session.step = "menu"; await save(session);
      if (user && user.role !== "buyer") return supplierAdminSummary(user, send);
      return send(menuText(user));
    case "cmd": case "help": case "commands": case "command":
      return send(CMD_TEXT);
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
      return myOrders(user, send);
    case "track": case "tracking": case "status":
      return trackOrder(session, user, arg, send);
    case "invoice": case "invoices": case "bill":
      return latestInvoice(user, send);
    case "cancel":
      return cancelFlow(session, user, send);
    case "offers": case "offer": case "discount":
      return send(head("🎉 *Bulk Discount Offers*\n\n• 50+ packs par *5% OFF*\n• 100+ packs par *10% OFF*\n\nDiscount total packs par lagta hai, saari products mila kar. Cart mein khud hi lag jata hai.\n*/catalogue* dekho."));
    case "payment": case "payments": case "pay":
      return send(head("💳 *Payment Methods*\n\n• Cash on Delivery (COD)\n• JazzCash\n• Easypaisa\n• Bank Transfer\n• PayFast (website par online)\n\nInvoice order confirm hone par banta hai, 30 din ki due date ke sath.\n*/invoice* se latest invoice dekho."));
    case "support": case "human": case "agent":
      return send(head(`🙋 *Support*\n\nInsaan se baat karne ke liye website par chat kholo: ${SITE}\nYa yahin apna sawal likh do, team jawab degi.\nMon–Sat, 9 AM – 6 PM • Lahore`));
  }

  // Bare number: menu choice, or product detail right after catalogue.
  if (/^\d+$/.test(lower)) {
    const n = parseInt(lower, 10);
    if (session.step === "catalogue" && n >= 1 && n <= session.lastCatalogue.length)
      return productDetail(session, user, n, send);
    const menuMap = { 1: "catalogue", 2: "cart", 3: "checkout", 4: "orders", 5: "track", 6: "invoice", 7: "offers", 8: "payment", 9: "support", 0: "cmd" };
    if (menuMap[n]) return handleMessage(phone, "/" + menuMap[n], send);
  }

  // Free-text fallback: existing AI (live catalogue context, price-safe).
  try {
    const chatbot = require("./chatbot");
    const result = await Promise.race([
      chatbot.answer(text, user),
      new Promise((r) => setTimeout(() => r(null), 25000)),
    ]);
    if (result && result.reply) return send(result.reply + "\n\n— */menu* likho saare options ke liye, */cmd* commands ke liye.");
  } catch (e) { /* fall through to menu hint */ }
  return send("Samajh nahi aya 🙏\n*/menu* likho options ke liye, */cmd* saari commands ke liye.");
}

module.exports = { handleMessage, CMD_TEXT, normalizePhone, menuText };
