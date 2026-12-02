// Payment model — one payment recorded against an order / invoice.
//
// Payments are recorded by supplier staff (routes/payments.js) after
// the buyer has paid by bank transfer, cash or another method agreed
// with the supplier. Recording a payment that covers an invoice in
// full also marks the invoice "paid" and the order's paymentStatus
// "paid" (see routes/payments.js). Partial payments set paymentStatus
// to "partial".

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
      enum: ["bank-transfer", "cash", "cheque", "other"],
      default: "bank-transfer",
    },
    // Supplier's own reference, e.g. a bank transaction ID.
    reference: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["recorded", "verified", "rejected"],
      default: "recorded",
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    // Supplier staff member who recorded the payment.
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

module.exports = mongoose.model("Payment", paymentSchema);
