// Invoice model — one invoice for one order.
//
// Invoices are issued by supplier staff (routes/invoices.js), usually
// automatically when an order is confirmed (see Step 3+ automation).
// invoiceNumber is unique and human-readable, e.g. "INV-2026-0001".
// status "issued" means the invoice is waiting for payment; "paid"
// means it is fully paid; "overdue" means dueAt has passed unpaid.
// dueAt is set when the invoice is issued (default 30 days, see the
// route); paidAt is filled when the payment is recorded.

const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, "Invoice amount cannot be negative"],
    },
    status: {
      type: String,
      enum: ["issued", "paid", "overdue"],
      default: "issued",
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    dueAt: {
      type: Date,
      required: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Invoice", invoiceSchema);
