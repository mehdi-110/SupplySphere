// Order model — one multi-product bulk order from a buyer.
//
// Checkout flow (routes/orders.js):
//   1. Check every line: the product exists, is active, has enough
//      stock, and qtyPacks meets its MOQ.
//   2. Price each line at the product's current pricePerPack and
//      calculate subtotal, bulkDiscount (utils/bulkDiscount.js) and total.
//   3. Stock is decremented only when the order is confirmed, so a
//      pending order never reserves stock by itself.
//
// Repeat orders: a buyer can copy a past order. The copy stores the
// original order in sourceOrder and is priced again at current prices,
// so a school copying last term's order pays today's prices.

const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    // Number of packs ordered.
    qtyPacks: {
      type: Number,
      required: true,
      min: [1, "Quantity in packs must be at least 1"],
    },
    // Price of one pack at the time of ordering (snapshot, so later
    // price changes do not rewrite old orders).
    pricePerPack: {
      type: Number,
      required: true,
      min: [0, "Price per pack cannot be negative"],
    },
    // qtyPacks * pricePerPack.
    lineTotal: {
      type: Number,
      required: true,
      min: [0, "Line total cannot be negative"],
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "An order must contain at least one item",
      },
    },
    // Sum of lineTotals, before the bulk discount.
    subtotal: {
      type: Number,
      required: true,
      min: [0, "Subtotal cannot be negative"],
    },
    // Bulk discount amount subtracted from the subtotal.
    bulkDiscount: {
      type: Number,
      default: 0,
      min: [0, "Bulk discount cannot be negative"],
    },
    // subtotal - bulkDiscount.
    total: {
      type: Number,
      required: true,
      min: [0, "Total cannot be negative"],
    },
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "packed",
        "shipped",
        "delivered",
        "cancelled",
      ],
      default: "pending",
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid", "partial"],
      default: "unpaid",
    },
    // How the buyer chose to pay at checkout (see
    // services/paymentMethods.js). "payfast" is the online gateway;
    // "jazzcash" / "easypaisa" / "bank-transfer" are manual payments
    // the buyer submits with a transaction ID; "cod" means cash on
    // delivery. Null when the buyer did not pick one yet.
    paymentMethod: {
      type: String,
      enum: ["payfast", "jazzcash", "easypaisa", "bank-transfer", "cod"],
      default: null,
    },
    shippingAddress: {
      type: String,
      trim: true,
      default: "",
    },
    // The order this order was copied from (repeat order), or null.
    sourceOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
