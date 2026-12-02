// AI Auto-Reorder — low-stock suggestions for the supplier.
//
// A product needs a reorder when its stock is at or below its MOQ,
// or at/below 10 packs. The suggested quantity is based on the last
// 30 days of sales (confirmed, packed, shipped or delivered orders):
//
//   suggestedQty = max(MOQ, ceil(30 days of average daily sales) - stock)
//
// so a product that sells fast gets a bigger suggestion than one that
// sells slowly. Urgency is "high" when stock is 0, "medium" when stock
// is at or below the MOQ, otherwise "low".
//
// This service only suggests. Nothing is ordered automatically — the
// supplier reviews the list on the dashboard and decides.

const Order = require("../models/Order");
const Product = require("../models/Product");

const SOLD_STATUSES = ["confirmed", "packed", "shipped", "delivered"];
const LOW_STOCK_FLOOR = 10;
const SALES_WINDOW_DAYS = 30;

// Pure scoring helper — exported for testing without a database.
function scoreReorder(product, soldInWindow) {
  const avgDaily = soldInWindow / SALES_WINDOW_DAYS;
  const cover30Days = Math.ceil(avgDaily * SALES_WINDOW_DAYS);
  const suggestedQty = Math.max(product.moq || 1, cover30Days - product.stock);
  let urgency = "low";
  if (product.stock <= 0) urgency = "high";
  else if (product.stock <= (product.moq || 0)) urgency = "medium";
  return { suggestedQty, urgency, avgDailySales: Math.round(avgDaily * 100) / 100 };
}

async function suggestReorders() {
  const products = await Product.find({ isActive: true })
    .select("name category packSize pricePerPack stock moq")
    .lean();
  const since = new Date();
  since.setDate(since.getDate() - SALES_WINDOW_DAYS);
  const orders = await Order.find({
    status: { $in: SOLD_STATUSES },
    createdAt: { $gte: since },
  })
    .select("items")
    .lean();
  const sold = {};
  for (const order of orders) {
    for (const item of order.items || []) {
      const id = String(item.product);
      sold[id] = (sold[id] || 0) + (item.qtyPacks || 0);
    }
  }
  const suggestions = [];
  for (const product of products) {
    const threshold = Math.max(product.moq || 0, LOW_STOCK_FLOOR);
    if (product.stock > threshold) continue;
    const scored = scoreReorder(product, sold[String(product._id)] || 0);
    suggestions.push({
      product: {
        _id: product._id,
        name: product.name,
        category: product.category,
        packSize: product.packSize,
        pricePerPack: product.pricePerPack,
        stock: product.stock,
        moq: product.moq,
      },
      soldLast30Days: sold[String(product._id)] || 0,
      ...scored,
    });
  }
  suggestions.sort(
    (a, b) =>
      ({ high: 0, medium: 1, low: 2 })[a.urgency] -
        ({ high: 0, medium: 1, low: 2 })[b.urgency] ||
      b.suggestedQty - a.suggestedQty
  );
  return suggestions;
}

module.exports = { suggestReorders, scoreReorder, LOW_STOCK_FLOOR, SALES_WINDOW_DAYS };
