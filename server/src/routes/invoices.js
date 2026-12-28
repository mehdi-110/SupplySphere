// Invoice routes — issuing invoices and viewing them.
//
// POST /api/invoices — supplier only: issue an invoice for an order.
//      One invoice per order in this step; invoiceNumber is generated
//      as INV-YYYY-NNNN. dueAt defaults to 30 days after issue.
// GET  /api/invoices — a buyer sees their own invoices; a supplier
//      sees all of them.
// GET  /api/invoices/:id — one invoice; a buyer may only open their own.
// PATCH /api/invoices/:id/overdue — supplier only: mark an invoice
//      overdue (the automated reminder job in a later step does this
//      itself when dueAt passes).

const express = require("express");
const Invoice = require("../models/Invoice");
const Order = require("../models/Order");
const {
  authenticate,
  requireRole,
  requireApprovedSupplier,
} = require("../middleware/auth");

const router = express.Router();

async function nextInvoiceNumber() {
  const year = new Date().getFullYear();
  const count = await Invoice.countDocuments({
    invoiceNumber: new RegExp(`^INV-${year}-`),
  });
  return `INV-${year}-${String(count + 1).padStart(4, "0")}`;
}

router.post(
  "/",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    const { orderId, dueDays } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ error: "orderId is required" });
    }
  try {
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    const existing = await Invoice.findOne({ order: orderId });
    if (existing) {
      return res
        .status(409)
        .json({ error: "This order already has an invoice", invoice: existing });
    }
    const days = Number(dueDays) || 30;
    const invoice = await Invoice.create({
      order: order._id,
      buyer: order.buyer,
      invoiceNumber: await nextInvoiceNumber(),
      amount: order.total,
      status: "issued",
      dueAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
    });
    return res.status(201).json(invoice);
  } catch (err) {
    return res.status(500).json({ error: "Failed to issue invoice" });
  }
});

router.get("/", authenticate, async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "buyer") {
      filter.buyer = req.user._id;
    }
    const invoices = await Invoice.find(filter)
      .populate("order", "total status createdAt")
      .populate("buyer", "name businessName email")
      .sort({ issuedAt: -1 });
    return res.json(invoices);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list invoices" });
  }
});

router.get("/:id", authenticate, async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate({
        path: "order",
        populate: { path: "items.product", select: "name" },
      })
      .populate("buyer", "name businessName email phone");
    if (!invoice) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    if (
      req.user.role === "buyer" &&
      String(invoice.buyer._id) !== String(req.user._id)
    ) {
      return res
        .status(403)
        .json({ error: "You can only view your own invoices" });
    }
    // A supplier applicant (pending) may not open invoices even by
    // id — only an approved supplier can.
    if (req.user.role === "supplier" && req.user.status !== "approved") {
      return res.status(403).json({
        error:
          "Your supplier account is not approved yet. Supplier tools unlock after admin approval.",
      });
    }
    return res.json(invoice);
  } catch (err) {
    return res.status(500).json({ error: "Failed to load invoice" });
  }
});

router.patch(
  "/:id/overdue",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const invoice = await Invoice.findByIdAndUpdate(
        req.params.id,
        { status: "overdue" },
        { new: true }
      );
      if (!invoice) {
        return res.status(404).json({ error: "Invoice not found" });
      }
      return res.json(invoice);
    } catch (err) {
      return res.status(500).json({ error: "Failed to update invoice" });
    }
  }
);

module.exports = router;
