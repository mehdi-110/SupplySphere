// Category routes.
// GET    /api/categories       — public: built-in + supplier-added slugs.
// POST   /api/categories       — supplier/admin: add a category by name.
// DELETE /api/categories/:slug — supplier/admin: remove an added
//                                category that has no products.
const express = require("express");
const Category = require("../models/Category");
const Product = require("../models/Product");
const {
  authenticate,
  requireRole,
  requireApprovedSupplier,
} = require("../middleware/auth");

const router = express.Router();

function slugify(name) {
  return String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

router.get("/", async (req, res) => {
  try {
    const added = await Category.find().sort({ createdAt: 1 });
    const slugs = [...Category.DEFAULT_CATEGORIES];
    for (const c of added) {
      if (!slugs.includes(c.slug)) slugs.push(c.slug);
    }
    return res.json(slugs);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list categories" });
  }
});

router.post(
  "/",
  authenticate,
  requireRole("supplier", "admin"),
  requireApprovedSupplier,
  async (req, res) => {
    const name = String(req.body.name || "").trim();
    const slug = slugify(name);
    if (!name || !slug) {
      return res.status(400).json({ error: "Category name is required" });
    }
    if (Category.DEFAULT_CATEGORIES.includes(slug)) {
      return res.status(409).json({ error: "This category already exists" });
    }
    try {
      const category = await Category.create({ slug, name });
      return res.status(201).json(category);
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ error: "This category already exists" });
      }
      return res.status(500).json({ error: "Could not add category" });
    }
  }
);

router.delete(
  "/:slug",
  authenticate,
  requireRole("supplier", "admin"),
  requireApprovedSupplier,
  async (req, res) => {
    const slug = req.params.slug;
    if (Category.DEFAULT_CATEGORIES.includes(slug)) {
      return res.status(400).json({ error: "Built-in categories cannot be removed" });
    }
    try {
      const inUse = await Product.countDocuments({ category: slug });
      if (inUse > 0) {
        return res
          .status(409)
          .json({ error: "Products still use this category" });
      }
      await Category.deleteOne({ slug });
      return res.json({ message: "Category removed" });
    } catch (err) {
      return res.status(500).json({ error: "Could not remove category" });
    }
  }
);

module.exports = router;
