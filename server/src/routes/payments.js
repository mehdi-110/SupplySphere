// Payment routes — recording payments, PayFast online payments and
// manual JazzCash / Easypaisa / bank-transfer submissions.
//
// POST /api/payments — supplier only: record a payment against an
//      order (and its invoice, when one exists). The payment amount is
//      added to the order's paid total: covering the order total marks
//      the order "paid" and the invoice "paid" (with paidAt); a smaller
//      amount marks the order "partial". Overpaying is rejected.
// GET  /api/payments — a buyer sees their own payments; a supplier
//      sees all of them.
// GET  /api/payments/methods — the payment methods offered at
//      checkout, whether PayFast is configured, and the supplier's
//      manual payment details (JazzCash / Easypaisa numbers, bank
//      account). No secret is ever returned here.
// POST /api/payments/manual — approved buyer only: submit a manual
//      payment (JazzCash / Easypaisa transaction ID or bank transfer
//      reference) for their own order. Created "pending": it counts
//      only after supplier staff verify it.
// POST /api/payments/:id/verify — supplier only: verify a pending
//      manual payment, which then counts towards the order total.
// POST /api/payments/:id/reject — supplier only: reject a pending
//      manual payment. Rejected payments never count.
// POST /api/payments/payfast/initiate — approved buyer only: start a
//      PayFast online payment for their own order. Returns the
//      PayFast checkout URL and the auto-submit form fields. The
//      payment is created "pending" and counts only after PayFast
//      confirms it.
// GET  /api/payments/payfast/callback — PayFast returns the buyer
//      here after payment. Verifies the validation hash, applies a
//      successful payment (once — a repeat visit changes nothing),
//      then redirects to the order page.
// POST /api/payments/payfast/ipn — PayFast server-to-server
//      notification. Verifies the validation hash and applies a
//      successful payment. Idempotent: a repeated notification for a
//      payment that is already verified is acknowledged and ignored.
//
// What counts as paid: only payments with status "recorded" or
// "verified". "pending" and "rejected" never count, so an online or
// manual payment can never be counted before it is real, and a
// repeated PayFast notification can never double-count.
//
// Stripe and PayPal are NOT offered: Stripe does not support merchant
// accounts in Pakistan and PayPal does not let Pakistani accounts
// receive payments. PayFast is the Pakistani gateway (see
// services/payfast.js and docs/PAYMENTS.md).

const express = require("express");
const Invoice = require("../models/Invoice");
const Order = require("../models/Order");
const Payment = require("../models/Payment");
const {
  authenticate,
  requireRole,
  requireApprovedSupplier,
} = require("../middleware/auth");
const payfast = require("../services/payfast");
const {
  PAYMENT_METHODS,
  isValidMethodId,
  manualDetails,
} = require("../services/paymentMethods");

const router = express.Router();

// Methods a supplier may record directly (the Payment model enum).
const RECORDABLE_METHODS = [
  "bank-transfer",
  "cash",
  "cheque",
  "other",
  "payfast",
  "jazzcash",
  "easypaisa",
  "cod",
];

// Methods a buyer may submit manually. Cash on delivery is not one:
// it needs no advance payment at all.
const MANUAL_METHODS = ["jazzcash", "easypaisa", "bank-transfer"];

// Statuses that count towards what has been paid on an order.
const COUNTED_STATUSES = ["recorded", "verified"];

async function countedPaidTotal(orderId) {
  const result = await Payment.aggregate([
    { $match: { order: orderId, status: { $in: COUNTED_STATUSES } } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  return result.length ? result[0].total : 0;
}

// Recompute the order's paymentStatus (and the invoice's, when the
// order is fully paid) from the counted payments. Safe to call more
// than once for the same payment: it recomputes from the database
// instead of adding the amount again.
async function applyPaymentToOrder(payment) {
  const order = await Order.findById(payment.order);
  if (!order) {
    return;
  }
  const paidTotal = await countedPaidTotal(order._id);
  order.paymentStatus =
    paidTotal >= order.total ? "paid" : paidTotal > 0 ? "partial" : "unpaid";
  await order.save();
  if (paidTotal >= order.total) {
    const invoice = await Invoice.findOne({ order: order._id });
    if (invoice && invoice.status !== "paid") {
      invoice.status = "paid";
      invoice.paidAt = payment.paidAt || new Date();
      await invoice.save();
    }
  }
}

function frontendBaseUrl() {
  return (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
}

// --- Supplier: record a payment directly (unchanged behaviour) ---

router.post(
  "/",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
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
  if (method && !RECORDABLE_METHODS.includes(method)) {
    return res.status(400).json({ error: "Invalid payment method" });
  }
  try {
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    const paidSoFar = await countedPaidTotal(order._id);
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
    await applyPaymentToOrder(payment);
    return res.status(201).json(payment);
  } catch (err) {
    return res.status(500).json({ error: "Failed to record payment" });
  }
});

// --- Payment methods offered at checkout ---

router.get("/methods", authenticate, async (req, res) => {
  return res.json({
    methods: PAYMENT_METHODS,
    payfastConfigured: payfast.isConfigured(),
    payfastSandbox: payfast.isSandbox(),
    currency: "PKR",
    manualDetails: manualDetails(),
  });
});

// --- Buyer: submit a manual payment for supplier verification ---

router.post("/manual", authenticate, requireRole("buyer"), async (req, res) => {
  const { orderId, method, amount, reference } = req.body || {};
  if (!orderId || !method) {
    return res.status(400).json({ error: "orderId and method are required" });
  }
  if (!MANUAL_METHODS.includes(method)) {
    return res.status(400).json({
      error:
        "Manual payments are JazzCash, Easypaisa or bank transfer. Cash on delivery needs no advance payment.",
    });
  }
  const referenceText = String(reference || "").trim();
  if (referenceText.length < 3) {
    return res.status(400).json({
      error: "Enter the transaction ID or reference from your payment",
    });
  }
  try {
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    if (String(order.buyer) !== String(req.user._id)) {
      return res
        .status(403)
        .json({ error: "You can only pay for your own orders" });
    }
    if (order.status === "cancelled") {
      return res
        .status(400)
        .json({ error: "A cancelled order cannot be paid" });
    }
    const paidSoFar = await countedPaidTotal(order._id);
    const due = Math.round((order.total - paidSoFar) * 100) / 100;
    if (due <= 0) {
      return res.status(400).json({ error: "This order is already paid" });
    }
    const amountNum =
      amount === undefined || amount === "" ? due : Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > due) {
      return res.status(400).json({
        error: `Amount must be greater than zero and at most ${due} (the amount still due).`,
      });
    }
    const invoice = await Invoice.findOne({ order: order._id });
    const payment = await Payment.create({
      order: order._id,
      invoice: invoice ? invoice._id : null,
      buyer: order.buyer,
      amount: amountNum,
      method,
      reference: referenceText,
      status: "pending",
      recordedBy: req.user._id,
    });
    return res.status(201).json(payment);
  } catch (err) {
    return res.status(500).json({ error: "Failed to submit payment" });
  }
});

// --- Supplier: verify or reject a pending manual payment ---

router.post(
  "/:id/verify",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const payment = await Payment.findById(req.params.id);
      if (!payment) {
        return res.status(404).json({ error: "Payment not found" });
      }
      if (payment.status !== "pending") {
        return res.status(400).json({
          error: `Only a pending payment can be verified (this one is ${payment.status})`,
        });
      }
      payment.status = "verified";
      await payment.save();
      await applyPaymentToOrder(payment);
      return res.json(payment);
    } catch (err) {
      return res.status(500).json({ error: "Failed to verify payment" });
    }
  }
);

router.post(
  "/:id/reject",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const payment = await Payment.findById(req.params.id);
      if (!payment) {
        return res.status(404).json({ error: "Payment not found" });
      }
      if (payment.status !== "pending") {
        return res.status(400).json({
          error: `Only a pending payment can be rejected (this one is ${payment.status})`,
        });
      }
      payment.status = "rejected";
      await payment.save();
      return res.json(payment);
    } catch (err) {
      return res.status(500).json({ error: "Failed to reject payment" });
    }
  }
);

// --- PayFast: start an online payment ---
// Defined before the /:id routes below so "payfast" is never read as
// a payment id.

router.post(
  "/payfast/initiate",
  authenticate,
  requireRole("buyer"),
  async (req, res) => {
    const { orderId, amount } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ error: "orderId is required" });
    }
    if (!payfast.isConfigured()) {
      return res.status(503).json({
        error:
          "PayFast is not set up yet. The supplier needs to add the PayFast merchant ID and secured key first.",
      });
    }
    try {
      const order = await Order.findById(orderId);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (String(order.buyer) !== String(req.user._id)) {
        return res
          .status(403)
          .json({ error: "You can only pay for your own orders" });
      }
      if (order.status === "cancelled") {
        return res
          .status(400)
          .json({ error: "A cancelled order cannot be paid" });
      }
      const paidSoFar = await countedPaidTotal(order._id);
      const due = Math.round((order.total - paidSoFar) * 100) / 100;
      if (due <= 0) {
        return res.status(400).json({ error: "This order is already paid" });
      }
      const amountNum =
        amount === undefined || amount === "" ? due : Number(amount);
      if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > due) {
        return res.status(400).json({
          error: `Amount must be greater than zero and at most ${due} (the amount still due).`,
        });
      }
      const invoice = await Invoice.findOne({ order: order._id });
      const basketId = payfast.buildBasketId(order._id);
      const payment = await Payment.create({
        order: order._id,
        invoice: invoice ? invoice._id : null,
        buyer: order.buyer,
        amount: amountNum,
        method: "payfast",
        reference: basketId,
        status: "pending",
        gateway: "payfast",
        gatewayBasketId: basketId,
        transactionId: basketId,
        recordedBy: req.user._id,
      });
      let token;
      try {
        token = await payfast.getAccessToken(basketId, amountNum);
      } catch (err) {
        // The buyer never reached PayFast, so the pending record is
        // removed instead of leaving a payment that can never complete.
        await Payment.findByIdAndDelete(payment._id);
        return res.status(502).json({
          error: "Could not start the PayFast payment. Please try again.",
        });
      }
      const base = frontendBaseUrl();
      // The IPN URL must point at this server's API, so it is built
      // from the incoming request host, not the frontend origin.
      const apiBase = `${req.protocol}://${req.get("host")}`;
      const form = payfast.buildCheckoutForm({
        token,
        basketId,
        amount: amountNum,
        urls: {
          successUrl: `${base}/orders/${order._id}?payment=success`,
          failureUrl: `${base}/orders/${order._id}?payment=failed`,
          ipnUrl: `${apiBase}/api/payments/payfast/ipn`,
        },
      });
      return res.status(201).json({
        paymentId: payment._id,
        basketId,
        amount: amountNum,
        currency: "PKR",
        checkoutUrl: form.url,
        formFields: form.fields,
      });
    } catch (err) {
      return res.status(500).json({ error: "Failed to start payment" });
    }
  }
);

// --- PayFast: buyer returns here after paying ---
// PayFast redirects with basket_id, err_code, transaction_id and
// validation_hash. A successful payment is applied exactly once;
// a repeat visit (or a forged-looking callback) changes nothing.

router.get("/payfast/callback", async (req, res) => {
  const basketId = String(req.query.basket_id || req.query.BASKET_ID || "");
  const errCode = String(req.query.err_code || req.query.ERR_CODE || "");
  const transactionId = String(
    req.query.transaction_id || req.query.TRANSACTION_ID || ""
  );
  const validationHash = String(
    req.query.validation_hash || req.query.VALIDATION_HASH || ""
  );
  const base = frontendBaseUrl();
  try {
    const payment = basketId
      ? await Payment.findOne({ gatewayBasketId: basketId })
      : null;
    if (!payment) {
      return res.redirect(`${base}/orders?payment=failed`);
    }
    const orderId = payment.order;
    const hashOk = payfast.verifyValidationHash({
      basketId,
      errCode,
      validationHash,
    });
    if (!hashOk || errCode !== "000") {
      return res.redirect(`${base}/orders/${orderId}?payment=failed`);
    }
    if (payment.status === "pending") {
      payment.status = "verified";
      if (transactionId) {
        payment.transactionId = transactionId;
      }
      payment.paidAt = new Date();
      await payment.save();
      await applyPaymentToOrder(payment);
    }
    return res.redirect(`${base}/orders/${orderId}?payment=success`);
  } catch (err) {
    return res.redirect(`${base}/orders?payment=failed`);
  }
});

// --- PayFast: server-to-server notification (IPN) ---
// PayFast posts the result here (form-encoded). Keys are normalised
// to lower case because PayFast may send them in either case. The
// answer is always 200 so PayFast does not retry a notification that
// was received but failed verification; only a verified "000" ever
// applies a payment, and only once.

router.post("/payfast/ipn", async (req, res) => {
  try {
    const body = req.body || {};
    const fields = {};
    for (const key of Object.keys(body)) {
      fields[String(key).toLowerCase()] = body[key];
    }
    const basketId = String(fields.basket_id || "");
    const errCode = String(fields.err_code || "");
    const transactionId = String(fields.transaction_id || "");
    const validationHash = String(fields.validation_hash || "");
    if (!basketId) {
      return res.json({ received: false, error: "basket_id is required" });
    }
    const payment = await Payment.findOne({ gatewayBasketId: basketId });
    if (!payment) {
      return res.json({ received: false, error: "unknown basket_id" });
    }
    if (payment.status !== "pending") {
      // Already handled (verified, recorded or rejected): a repeated
      // notification is acknowledged and ignored, never counted again.
      return res.json({ received: true, duplicate: true });
    }
    const hashOk = payfast.verifyValidationHash({
      basketId,
      errCode,
      validationHash,
    });
    if (!hashOk || errCode !== "000") {
      return res.json({ received: false, error: "validation failed" });
    }
    payment.status = "verified";
    if (transactionId) {
      payment.transactionId = transactionId;
    }
    payment.paidAt = new Date();
    await payment.save();
    await applyPaymentToOrder(payment);
    return res.json({ received: true });
  } catch (err) {
    return res.json({ received: false, error: "failed to process IPN" });
  }
});

// --- List payments ---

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
