// AI Product Recommendations — local ranking first, Ollama only for words.
//
// The ranking itself is plain data logic, so recommendations work even
// when Ollama is down (see docs/AI.md). It scores every active,
// in-stock product for one buyer:
//
//   +2 per pack the buyer ordered of that product before
//   +1 per pack the buyer ordered in the same category before
//   +1 per pack other buyers of the same business type ordered
//   +2 seasonal boost for exercise books and notebooks in August,
//      September and January (back-to-school terms)
//
// Products the buyer already buys a lot of rise to the top, and a
// school that ordered exercise books last term sees them suggested
// again this term. Out-of-stock products are never recommended.
//
// Ollama is only asked to write the one-line reason shown with a
// recommendation ("Because you ordered 40 packs last term"). When it
// is unavailable the template reason is used instead.

const Order = require("../models/Order");
const Product = require("../models/Product");
const ollama = require("./ollama");

const SEASONAL_CATEGORIES = ["exercise-books", "notebooks"];
const SEASONAL_MONTHS = [0, 7, 8]; // January, August, September (0-based)

// Pure scoring helper — exported for testing without a database.
// `history` is { productCounts, categoryCounts, typeCounts } as maps
// from id/category to packs ordered.
function scoreProduct(product, history, now) {
  let score = 0;
  score += 2 * (history.productCounts[product._id.toString()] || 0);
  score += history.categoryCounts[product.category] || 0;
  score += history.typeCounts[product._id.toString()] || 0;
  if (
    SEASONAL_CATEGORIES.includes(product.category) &&
    SEASONAL_MONTHS.includes((now || new Date()).getMonth())
  ) {
    score += 2;
  }
  return score;
}

function templateReason(product, history) {
  const own = history.productCounts[product._id.toString()] || 0;
  if (own > 0) {
    return `You ordered ${own} packs of this before.`;
  }
  const inCategory = history.categoryCounts[product.category] || 0;
  if (inCategory > 0) {
    return `Popular with buyers like you in ${product.category}.`;
  }
  if (SEASONAL_CATEGORIES.includes(product.category)) {
    return "A back-to-school favourite this term.";
  }
  return "Popular in the catalogue.";
}

// Rank products for one buyer. Returns up to `limit` items:
// { product, score, reason } with the product as a plain object.
async function recommendForBuyer(user, limit) {
  const products = await Product.find({ isActive: true, stock: { $gt: 0 } })
    .select("name category description packSize pricePerPack stock moq")
    .lean();
  if (products.length === 0) {
    return [];
  }

  const history = { productCounts: {}, categoryCounts: {}, typeCounts: {} };
  const orders = await Order.find({ status: { $ne: "cancelled" } })
    .select("buyer items")
    .populate("buyer", "businessType")
    .lean();
  for (const order of orders) {
    const isOwn = user && String(order.buyer._id) === String(user._id);
    const sameType =
      user && order.buyer && order.buyer.businessType === user.businessType;
    for (const item of order.items || []) {
      const id = String(item.product);
      const qty = item.qtyPacks || 0;
      if (isOwn) {
        history.productCounts[id] = (history.productCounts[id] || 0) + qty;
      }
      if (sameType) {
        history.typeCounts[id] = (history.typeCounts[id] || 0) + qty;
      }
    }
  }
  // Category counts come from the buyer's own orders only.
  for (const order of orders) {
    if (!user || String(order.buyer._id) !== String(user._id)) continue;
    for (const item of order.items || []) {
      const product = products.find((p) => String(p._id) === String(item.product));
      if (product) {
        history.categoryCounts[product.category] =
          (history.categoryCounts[product.category] || 0) + (item.qtyPacks || 0);
      }
    }
  }

  const now = new Date();
  const scored = products
    .map((product) => ({
      product,
      score: scoreProduct(product, history, now),
      reason: templateReason(product, history),
    }))
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .slice(0, limit || 6);

  // Optional: let Ollama rewrite the reasons in friendlier words.
  // The ranking never depends on it.
  if (await ollama.isAvailable()) {
    const lines = scored
      .map((s, i) => `${i + 1}. ${s.product.name} (${s.product.category})`)
      .join("\n");
    const rewritten = await ollama.generate(
      "You write one short reason per product (under 12 words each), one per line, in the same order. Do not invent prices or stock levels.",
      `Write a short reason to recommend each of these stationery products to a wholesale buyer:\n${lines}`
    );
    if (rewritten) {
      const reasons = rewritten
        .split("\n")
        .map((line) => line.replace(/^\d+[.)]\s*/, "").trim())
        .filter(Boolean);
      scored.forEach((item, i) => {
        const reason = reasons[i];
        if (!reason) return;
        // The small model often shifts lines: a reason naming a
        // different product (or an intro line) belongs to another
        // card, so keep the accurate template reason instead.
        const lower = reason.toLowerCase();
        const namesOther = scored.some(
          (other, j) =>
            j !== i && lower.includes(other.product.name.toLowerCase())
        );
        if (namesOther || lower.startsWith("here are")) return;
        item.reason = reason;
      });
    }
  }
  return scored;
}

module.exports = { recommendForBuyer, scoreProduct, templateReason };
