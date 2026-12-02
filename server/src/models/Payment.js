// Payment model — one payment recorded against an order / invoice.
//
// Three ways a payment is created:
//   1. Supplier records it (routes/payments.js POST /) after the buyer
//      paid by bank transfer, cash or another method agreed with the
//      supplier. It is created with status "recorded" and counts
//      towards the order total at once.
//   2. Buyer submits a manual payment (POST /payments/manual) with a
//      JazzCash / Easypaisa transaction ID or a bank transfer
//      reference. It is created with status "pending" and counts
//      towards the order total only after supplier staff verify it
//      (POST /payments/:id/verify). A rejected submission never
//      counts.
//   3. Buyer pays online through PayFast (POST /payments/payfast/
//      initiate). It is created with status "pending" and counts only
//      after PayFast confirms it — either the IPN post or the return
//      callback — and the payment is marked "verified".
//
// Recording a payment that covers an invoice in full also marks the
// invoice "paid" and the order's paymentStatus "paid" (see
// routes/payments.js). Partial payments set paymentStatus to
// "partial". Overpaying is rejected.
//
// Only statuses "recorded" and "verified" count towards what has been
// paid. "pending" and "rejected" never count, so a payment can never
// be counted twice or counted before it is real.

const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    // The order this payment belongs to.
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    // The invoice this payment belongs to, when it is linked to one.
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
    },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0.01, "Payment amount must be greater than zero"],
    },
    method: {
      type: String,
      enum: [
        "bank-transfer",
        "cash",
        "cheque",
        "other",
        "payfast",
        "jazzcash",
        "easypaisa",
        "cod",
      ],
      default: "bank-transfer",
    },
    // Supplier's own reference, or the transaction ID / reference the
    // buyer submitted for a manual JazzCash, Easypaisa or bank
    // transfer payment.
    reference: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["recorded", "verified", "rejected", "pending"],
      default: "recorded",
    },
    // Gateway that handled an online payment, e.g. "payfast".
    // Empty for manual and supplier-recorded payments.
    gateway: {
      type: String,
      trim: true,
      default: "",
    },
    // PayFast basket id (also stored as transactionId). The callback
    // and the IPN find the payment again by this value, and it is
    // how a repeated notification is recognised as a duplicate.
    gatewayBasketId: {
      type: String,
      trim: true,
      default: "",
    },
    // Gateway transaction id, e.g. the PayFast transaction id, or
    // the basket id until PayFast returns a transaction id.
    transactionId: {
      type: String,
      trim: true,
      default: "",
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    // Staff member who recorded the payment, or the buyer who
    // submitted a manual / online payment.
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ gatewayBasketId: 1 }, { sparse: true });

module.exports = mongoose.model("Payment", paymentSchema);
