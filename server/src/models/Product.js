// Product model — one catalogue listing.
//
// A product is sold in packs: packSize is how many units are in one
// pack, pricePerPack is the wholesale price of one pack, stock is how
// many packs are available, and moq (minimum order quantity) is the
// smallest number of packs a buyer may order of this product.
// Wholesale prices are only shown to approved buyers — see
// routes/products.js, which strips pricePerPack for other callers.

const mongoose = require("mongoose");

const CATEGORIES = [
  "schoolbooks",
  "exercise-books",
  "notebooks",
  "writing-materials",
  "paper",
  "filing",
  "art-materials",
];

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
    },
    category: {
      type: String,
      match: [/^[a-z0-9]+(-[a-z0-9]+)*$/, "Invalid category"],
      required: [true, "Category is required"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    // Photo URL for the product (Unsplash). The frontend shows this
    // photo on the product card; if it is empty the frontend falls
    // back to the category photo, then to a gradient + emoji.
    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    // Number of units in one pack, e.g. 12 copies per pack.
    packSize: {
      type: Number,
      required: [true, "Pack size is required"],
      min: [1, "Pack size must be at least 1"],
    },
    // Wholesale price of one pack, in the store currency.
    pricePerPack: {
      type: Number,
      required: [true, "Price per pack is required"],
      min: [0, "Price per pack cannot be negative"],
    },
    // Packs currently in stock.
    stock: {
      type: Number,
      required: [true, "Stock is required"],
      min: [0, "Stock cannot be negative"],
      default: 0,
    },
    // Minimum number of packs per order line for this product.
    moq: {
      type: Number,
      required: [true, "Minimum order quantity is required"],
      min: [1, "Minimum order quantity must be at least 1"],
      default: 1,
    },
    // Owning supplier: every supplier has their own catalogue.
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    // Listed (true) or hidden (false). Hidden products stay in the
    // database but are not shown in the catalogue.
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Product", productSchema);
module.exports.CATEGORIES = CATEGORIES;
