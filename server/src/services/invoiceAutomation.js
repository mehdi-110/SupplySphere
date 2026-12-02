// Automated Invoices and Payment Reminders.
//
// Two jobs, both with no external service involved:
//
//   1. Auto-create an invoice when an order is confirmed. The orders
//      route calls createInvoiceForOrder() when a supplier confirms an
//      order; one invoice per order, amount = order total, due 30 days
//      after issue. If an invoice already exists for the order it is
//      returned unchanged, so confirming twice never duplicates it.
//   2. Payment reminders. findReminders() lists invoices that are due
//      soon (due within 3 days) and invoices that are overdue, with the
//      buyer's contact details, so the supplier — or the WhatsApp
//      notifier in a later step — can remind them. markOverdue() flips
//      issued invoices whose due date has passed to "overdue".
//
// This service only prepares reminders; it does not send emails or
// WhatsApp messages by itself. Sending is a separate, explicit step.

const Invoice = require("../models/Invoice");
const Order = require("../models/Order");

const DUE_DAYS = 30;
const REMINDER_WINDOW_DAYS = 3;

async function nextInvoiceNumber() {
  const year = new Date().getFullYear();
  const count = await Invoice.countDocuments({
    invoiceNumber: new RegExp(`^INV-${year}-`),
  });
  return `INV-${year}-${String(count + 1).padStart(4, "0")}`;
}

// Create the invoice for an order, or return the existing one.
// Returns null when the order does not exist.
async function createInvoiceForOrder(orderId) {
  const existing = await Invoice.findOne({ order: orderId });
  if (existing) {
    return existing;
  }
  const order = await Order.findById(orderId);
  if (!order) {
    return null;
  }
  const issuedAt = new Date();
  const dueAt = new Date(issuedAt);
  dueAt.setDate(dueAt.getDate() + DUE_DAYS);
  const invoice = new Invoice({
    order: order._id,
    buyer: order.buyer,
    invoiceNumber: await nextInvoiceNumber(),
    amount: order.total,
    status: "issued",
    issuedAt,
    dueAt,
  });
  await invoice.save();
  return invoice;
}

// Mark issued invoices past their due date as overdue. Returns how
// many were flipped.
async function markOverdue(now) {
  const today = now || new Date();
  const result = await Invoice.updateMany(
    { status: "issued", dueAt: { $lt: today } },
    { $set: { status: "overdue" } }
  );
  return result.modifiedCount || 0;
}

// Lists for the reminder run. `now` is injectable for testing.
async function findReminders(now) {
  const today = now || new Date();
  const soonDate = new Date(today);
  soonDate.setDate(soonDate.getDate() + REMINDER_WINDOW_DAYS);

  const dueSoon = await Invoice.find({
    status: "issued",
    dueAt: { $gte: today, $lte: soonDate },
  })
    .populate("buyer", "name businessName email phone")
    .sort({ dueAt: 1 })
    .lean();
  const overdue = await Invoice.find({ status: "overdue" })
    .populate("buyer", "name businessName email phone")
    .sort({ dueAt: 1 })
    .lean();

  const day = 24 * 60 * 60 * 1000;
  return {
    dueSoon: dueSoon.map((inv) => ({
      invoiceId: inv._id,
      invoiceNumber: inv.invoiceNumber,
      amount: inv.amount,
      dueAt: inv.dueAt,
      daysUntilDue: Math.ceil((new Date(inv.dueAt) - today) / day),
      buyer: inv.buyer,
    })),
    overdue: overdue.map((inv) => ({
      invoiceId: inv._id,
      invoiceNumber: inv.invoiceNumber,
      amount: inv.amount,
      dueAt: inv.dueAt,
      daysOverdue: Math.floor((today - new Date(inv.dueAt)) / day),
      buyer: inv.buyer,
    })),
  };
}

module.exports = { createInvoiceForOrder, markOverdue, findReminders, DUE_DAYS, REMINDER_WINDOW_DAYS };
