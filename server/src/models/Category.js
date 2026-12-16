// Category model — a catalogue category the supplier can add from
// the panel. The seven built-in categories live in DEFAULT_CATEGORIES
// and are always offered; rows in this collection are extra ones
// added later (slug is what Product.category stores).
const mongoose = require("mongoose");

const DEFAULT_CATEGORIES = [
  "schoolbooks",
  "exercise-books",
  "notebooks",
  "writing-materials",
  "paper",
  "filing",
  "art-materials",
];

const categorySchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9]+(-[a-z0-9]+)*$/, "Invalid category slug"],
    },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Category", categorySchema);
module.exports.DEFAULT_CATEGORIES = DEFAULT_CATEGORIES;
