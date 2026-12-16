// Order routes — checkout, tracking and repeat orders.
//
// POST /api/orders — approved buyer only. Checkout:
//   1. For every line, load the product and check it exists, is active,
//      has enough stock, and qtyPacks meets its MOQ.
//   2. Price every line at the product's current pricePerPack.
//   3. Calculate subtotal, bulk discount (utils/bulkDiscount.js) and total.
//   4. Save the order as "pending". Stock is decremented only when the
//      supplier confirms the order (PATCH /:id/status -> "confirmed"),
//      so a pending order never reserves stock by itself.
// GET  /api/orders/mine — the buyer's own orders, newest first.
// GET  /api/orders      — supplier only: all orders, newest first.
// GET  /api/orders/:id  — one order; a buyer may only open their own.
// POST /api/orders/:id/repeat — approved buyer only: copy a past order.
//      Lines are re-priced at current prices and re-checked against
//      stock and MOQ, and the new order records sourceOrder.
// PATCH /api/orders/:id/status — supplier only: move an order through
//      pending -> confirmed -> packed -> shipped -> delivered, or
//      cancel it. Confirming decrements stock; cancelling a confirmed
//      order restores it.

const express = require("express");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { calculateBulkDiscount } = require("../utils/bulkDiscount");
const {
  authenticate,
  requireRole,
  requireApprovedBuyer,
  requireApprovedSupplier,
} = require("../middleware/auth");

const router = express.Router();

const STATUS_FLOW = [
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
];

// Load lines from the request, check stock/MOQ and price them at
// current prices. Returns { lines, subtotal, totalPacks } or throws
// an Error with a plain message for a 400 response.
async function priceAndCheckLines(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error("An order must contain at least one item");
  }
  const lines = [];
  let subtotal = 0;
  let totalPacks = 0;
  for (const item of rawItems) {
    const product = await Product.findById(item.product);
    if (!product || !product.isActive) {
      throw new Error(`Product not found: ${item.product}`);
    }
    const qtyPacks = Number(item.qtyPacks);
    if (!Number.isInteger(qtyPacks) || qtyPacks < 1) {
      throw new Error(`Invalid quantity for ${product.name}`);
    }
    if (qtyPacks < product.moq) {
      throw new Error(
        `${product.name} needs at least ${product.moq} packs (MOQ)`
      );
    }
    if (qtyPacks > product.stock) {
      throw new Error(
        `Only ${product.stock} packs of ${product.name} are in stock`
      );
    }
    const lineTotal = qtyPacks * product.pricePerPack;
    lines.push({
      product: product._id,
      qtyPacks,
      pricePerPack: product.pricePerPack,
      lineTotal,
    });
    subtotal += lineTotal;
    totalPacks += qtyPacks;
  }
  return { lines, subtotal, totalPacks };
}

// Unique supplier names behind an order's products, for the buyer
// email / WhatsApp messages ("Supplier: SupplySphere Wholesale").
async function supplierNamesFor(lines) {
  try {
    const ids = [...new Set(lines.map((l) => String(l.product)))];
    const products = await Product.find({ _id: { $in: ids } }).populate(
      "supplier",
      "name businessName"
    );
    const names = [
      ...new Set(
        products
          .map((p) => p.supplier && (p.supplier.businessName || p.supplier.name))
          .filter(Boolean)
      ),
    ];
    return names.join(", ");
  } catch (err) {
    return "";
  }
}

function totals(subtotal, totalPacks) {
  const { rate, discount } = calculateBulkDiscount(subtotal, totalPacks);
  return { bulkDiscount: discount, total: subtotal - discount, rate };
}

router.post(
  "/",
  authenticate,
  requireApprovedBuyer,
  async (req, res) => {
    try {
      const { lines, subtotal, totalPacks } = await priceAndCheckLines(
        req.body.items
      );
      const { bulkDiscount, total } = totals(subtotal, totalPacks);
      const { isValidMethodId } = require("../services/paymentMethods");
      const paymentMethod =
        req.body.paymentMethod && isValidMethodId(req.body.paymentMethod)
          ? req.body.paymentMethod
          : null;
      const order = await Order.create({
        buyer: req.user._id,
        items: lines,
        subtotal,
        bulkDiscount,
        total,
        paymentMethod,
        shippingAddress: req.body.shippingAddress || req.user.address || "",
      });
      // Step 19 — n8n, fire and forget: n8n sends the order
      // confirmation (Brevo email + WhatsApp). Never awaited and never
      // allowed to fail the order — see services/n8n.js.
      const supplierNames = await supplierNamesFor(lines);
      require("../services/n8n")
        .postEvent("order.created", {
          orderId: String(order._id),
          buyerId: String(req.user._id),
          buyerEmail: req.user.email,
          buyerName: req.user.businessName || req.user.name,
          buyerPhone: req.user.phone || null,
          supplierNames,
          total: order.total,
          itemCount: lines.length,
          paymentMethod: order.paymentMethod,
        })
        .catch(() => {});
      return res.status(201).json(order);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
);

router.get("/mine", authenticate, requireRole("buyer"), async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.user._id })
      .populate("items.product", "name category packSize")
      .sort({ createdAt: -1 });
    return res.json(orders);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list orders" });
  }
});

router.get(
  "/",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = req.query.status;
    }
    const orders = await Order.find(filter)
      .populate("buyer", "name businessName email")
      .populate("items.product", "name category packSize")
      .sort({ createdAt: -1 });
    return res.json(orders);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list orders" });
  }
});

router.get("/:id", authenticate, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate("buyer", "name businessName email")
      .populate("items.product", "name category packSize pricePerPack");
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    if (
      req.user.role === "buyer" &&
      String(order.buyer._id) !== String(req.user._id)
    ) {
      return res
        .status(403)
        .json({ error: "You can only view your own orders" });
    }
    // A supplier applicant (pending) may not open other people's
    // orders even by id — only an approved supplier can.
    if (req.user.role === "supplier" && req.user.status !== "approved") {
      return res.status(403).json({
        error:
          "Your supplier account is not approved yet. Supplier tools unlock after admin approval.",
      });
    }
    return res.json(order);
  } catch (err) {
    return res.status(500).json({ error: "Failed to load order" });
  }
});

router.post(
  "/:id/repeat",
  authenticate,
  requireApprovedBuyer,
  async (req, res) => {
    try {
      const original = await Order.findById(req.params.id);
      if (!original) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (
        req.user.role === "buyer" &&
        String(original.buyer) !== String(req.user._id)
      ) {
        return res
          .status(403)
          .json({ error: "You can only repeat your own orders" });
      }
      // Apply the caller's quantity changes (e.g. more exercise-book
      // packs), then re-price everything at current prices.
      const overrides = new Map(
        (req.body.items || []).map((i) => [String(i.product), i.qtyPacks])
      );
      const rawItems = original.items.map((item) => ({
        product: item.product,
        qtyPacks: overrides.has(String(item.product))
          ? overrides.get(String(item.product))
          : item.qtyPacks,
      }));
      const { lines, subtotal, totalPacks } =
        await priceAndCheckLines(rawItems);
      const { bulkDiscount, total } = totals(subtotal, totalPacks);
      const order = await Order.create({
        buyer: req.user._id,
        items: lines,
        subtotal,
        bulkDiscount,
        total,
        shippingAddress: req.body.shippingAddress || original.shippingAddress,
        sourceOrder: original._id,
      });
      // Step 19 — n8n, fire and forget (see the POST / handler above).
      require("../services/n8n")
        .postEvent("order.created", {
          orderId: String(order._id),
          buyerId: String(req.user._id),
          buyerEmail: req.user.email,
          buyerName: req.user.businessName || req.user.name,
          buyerPhone: req.user.phone || null,
          total: order.total,
          itemCount: lines.length,
          paymentMethod: order.paymentMethod,
          sourceOrder: String(original._id),
        })
        .catch(() => {});
      return res.status(201).json(order);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
);

router.patch(
  "/:id/status",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    const { status } = req.body || {};
    if (![...STATUS_FLOW, "cancelled"].includes(status)) {
      return res.status(400).json({ error: "Invalid order status" });
    }
    try {
      const order = await Order.findById(req.params.id);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (order.status === "cancelled" || order.status === "delivered") {
        return res
          .status(400)
          .json({ error: `A ${order.status} order cannot change status` });
      }
      // Confirming reserves the stock; cancelling a confirmed order
      // gives it back. Other moves leave stock alone.
      if (status === "confirmed" && order.status === "pending") {
        for (const item of order.items) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { stock: -item.qtyPacks },
          });
        }
      }
      if (status === "cancelled" && order.status !== "pending") {
        for (const item of order.items) {
          await Product.findByIdAndUpdate(item.product, {
            $inc: { stock: item.qtyPacks },
          });
        }
      }
      order.status = status;
      await order.save();
      // Step 5 automation (best effort — never fail the status change):
      // confirming an order auto-creates its invoice, and confirming,
      // shipping or delivering sends the buyer a WhatsApp notification.
      try {
        if (status === "confirmed") {
          const { createInvoiceForOrder } = require("../services/invoiceAutomation");
          await createInvoiceForOrder(order._id);
        }
        if (["confirmed", "shipped", "delivered"].includes(status)) {
          const whatsapp = require("../services/whatsapp");
          const populated = await Order.findById(order._id).populate(
            "buyer",
            "phone name businessName"
          );
          populated.supplierNames = await supplierNamesFor(order.items || []);
          await whatsapp.sendOrderNotification(populated, status);
        }
      } catch (err) {
        console.error("Step 5 automation failed for order", order._id, err.message);
      }
      // Step 19 — n8n, fire and forget: the workflow can email the
      // buyer about the status change and notify the supplier.
      require("../services/n8n")
        .postEvent("order.status_changed", {
          orderId: String(order._id),
          buyerId: String(order.buyer),
          status,
          total: order.total,
        })
        .catch(() => {});
      return res.json(order);
    } catch (err) {
      return res.status(500).json({ error: "Failed to update order status" });
    }
  }
);

module.exports = router;
