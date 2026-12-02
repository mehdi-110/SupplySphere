// Payment routes — recording payments and viewing them.
//
// POST /api/payments — supplier only: record a payment against an
//      order (and its invoice, when one exists). The payment amount is
//      added to the order's paid total: covering the order total marks
//      the order "paid" and the invoice "paid" (with paidAt); a smaller
//      amount marks the order "partial". Overpaying is rejected.
// GET  /api/payments — a buyer sees their own payments; a supplier
//      sees all of them.

const express = require("express");
const Invoice = require("../models/Invoice");
const Order = require("../models/Order");
const Payment = require("../models/Payment");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();

router.post("/", authenticate, requireRole("supplier"), async (req, res) => {
  const { orderId, amount, method, reference, paidAt } = req.body || {};
  if (!orderId || amount === undefined) {
    return res
      .status(400)
      .json({ error: "orderId and amount are required" });
  }
  const amountNum = Number(amount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    return res.status(400).json({ error: "Amount must be greater than zero" });
  }
  try {
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    const alreadyPaid = await Payment.aggregate([
      { $match: { order: order._id, status: { $ne: "rejected" } } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const paidSoFar = alreadyPaid.length ? alreadyPaid[0].total : 0;
    if (paidSoFar + amountNum > order.total) {
      return res.status(400).json({
        error: `Payment exceeds the order total. ${order.total - paidSoFar} is still due.`,
      });
    }
    const invoice = await Invoice.findOne({ order: order._id });
    const payment = await Payment.create({
      order: order._id,
      invoice: invoice ? invoice._id : null,
      buyer: order.buyer,
      amount: amountNum,
      method: method || "bank-transfer",
      reference: reference || "",
      paidAt: paidAt ? new Date(paidAt) : new Date(),
      recordedBy: req.user._id,
    });
    const newPaidTotal = paidSoFar + amountNum;
    order.paymentStatus = newPaidTotal >= order.total ? "paid" : "partial";
    await order.save();
    if (invoice && newPaidTotal >= order.total) {
      invoice.status = "paid";
      invoice.paidAt = payment.paidAt;
      await invoice.save();
    }
    return res.status(201).json(payment);
  } catch (err) {
    return res.status(500).json({ error: "Failed to record payment" });
  }
});

router.get("/", authenticate, async (req, res) => {
  try {
    const filter = {};
    if (req.user.role === "buyer") {
      filter.buyer = req.user._id;
    }
    const payments = await Payment.find(filter)
      .populate("order", "total status")
      .populate("invoice", "invoiceNumber")
      .populate("buyer", "name businessName email")
      .sort({ paidAt: -1 });
    return res.json(payments);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list payments" });
  }
});

module.exports = router;
