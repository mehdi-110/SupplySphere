// Product routes — the wholesale catalogue.
//
// GET  /api/products     — public list of active products. Wholesale
//                          prices (pricePerPack) are only included for
//                          an approved buyer or supplier staff; anyone
//                          else sees the catalogue without prices.
// GET  /api/products/:id — one product, same price rule.
// POST /api/products     — supplier only: create a product.
// PUT  /api/products/:id — supplier only: update stock, price and
//                          other fields.
// DELETE /api/products/:id — supplier only: hide a product
//                          (sets isActive to false; nothing is deleted).

const express = require("express");
const Product = require("../models/Product");
const {
  authenticate,
  requireRole,
  requireApprovedSupplier,
} = require("../middleware/auth");

const router = express.Router();

// Optional auth: if a valid token is sent, attach the user so the
// price rule can be applied; without a token the catalogue is public
// but priceless. A bad token is ignored here (not a 401), because
// the public catalogue must stay readable.
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return next();
  }
  return authenticate(req, res, next);
}

function hidePriceIfNeeded(product, user) {
  const obj = product.toObject ? product.toObject() : product;
  const canSeePrice =
    user &&
    (user.role === "supplier" ||
      (user.role === "buyer" && user.status === "approved"));
  if (!canSeePrice) {
    delete obj.pricePerPack;
  }
  return obj;
}

router.get("/", optionalAuth, async (req, res) => {
  const filter = { isActive: true };
  if (req.query.category) {
    filter.category = req.query.category;
  }
  if (req.query.supplier) {
    filter.supplier = req.query.supplier;
  }
  // A supplier asking for "mine" sees only their own catalogue.
  if (req.query.mine === "1" && req.user && req.user.role === "supplier") {
    filter.supplier = req.user._id;
  }
  try {
    const products = await Product.find(filter)
      .populate("supplier", "name businessName")
      .sort({ category: 1, name: 1 });
    return res.json(products.map((p) => hidePriceIfNeeded(p, req.user)));
  } catch (err) {
    return res.status(500).json({ error: "Failed to list products" });
  }
});

router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).populate(
      "supplier",
      "name businessName"
    );
    if (!product || !product.isActive) {
      return res.status(404).json({ error: "Product not found" });
    }
    return res.json(hidePriceIfNeeded(product, req.user));
  } catch (err) {
    return res.status(500).json({ error: "Failed to load product" });
  }
});

// Supplier-only from here on. Stock and price updates go through PUT.
// A supplier must be approved by the admin first
// (requireApprovedSupplier) — a pending supplier applicant cannot
// create, edit or hide products.
router.post(
  "/",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const product = await Product.create({
        ...req.body,
        supplier: req.user._id,
      });
      return res.status(201).json(product);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
);

router.put(
  "/:id",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const existing = await Product.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: "Product not found" });
      }
      if (
        existing.supplier &&
        String(existing.supplier) !== String(req.user._id)
      ) {
        return res
          .status(403)
          .json({ error: "This product belongs to another supplier" });
      }
      const { supplier, ...fields } = req.body || {};
      const product = await Product.findByIdAndUpdate(
        req.params.id,
        fields,
        {
          new: true,
          runValidators: true,
        }
      );
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }
      return res.json(product);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
);

router.delete(
  "/:id",
  authenticate,
  requireRole("supplier"),
  requireApprovedSupplier,
  async (req, res) => {
    try {
      const existing = await Product.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: "Product not found" });
      }
      if (
        existing.supplier &&
        String(existing.supplier) !== String(req.user._id)
      ) {
        return res
          .status(403)
          .json({ error: "This product belongs to another supplier" });
      }
      const product = await Product.findByIdAndUpdate(
        req.params.id,
        { isActive: false },
        { new: true }
      );
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }
      return res.json({ message: "Product hidden from the catalogue", product });
    } catch (err) {
      return res.status(500).json({ error: "Failed to hide product" });
    }
  }
);

module.exports = router;
