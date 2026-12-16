// Admin routes — supplier and admin work: buyer approval, supplier
// approval, dashboard counts and sales analytics.
//
// Every route here requires a logged-in supplier or admin
// (authenticate + requireRole("supplier", "admin")), and a supplier
// must be approved by the admin first (requireApprovedSupplier) — a
// supplier who only applied (status "pending") cannot approve buyers
// or see the dashboard. The admin passes both gates automatically.
//
// GET  /api/admin/dashboard
//   Counts for the supplier home page: pending buyers, total buyers,
//   pending orders, total orders, total sales (non-cancelled orders)
//   and low-stock products (stock of 10 packs or fewer).
// GET  /api/admin/buyers?status=pending|approved|rejected|all
//   List buyer accounts, newest first. Defaults to pending, which is
//   the list the supplier works through first.
// POST /api/admin/buyers/:id/approve — approve a buyer account.
// POST /api/admin/buyers/:id/reject  — reject a buyer account.
// GET  /api/admin/stats — admin only. Platform counts: pending and
//   total suppliers, pending and total buyers, total orders, total
//   revenue (non-cancelled orders) and total products.
// GET  /api/admin/suppliers?status=pending|approved|rejected|all
//   Admin only. List supplier accounts, newest first. Defaults to
//   pending — the applications the admin works through first.
// POST /api/admin/suppliers/:id/approve — admin only. Approve a
//   supplier application; the supplier can then use supplier routes.
// POST /api/admin/suppliers/:id/reject  — admin only.
// GET  /api/admin/orders — all orders, newest first, buyer populated.
// GET  /api/admin/products — all products, newest first.
// GET  /api/admin/analytics
//   Total sales, orders by status, top 5 products by packs sold,
//   top 5 buyers by total spent, and monthly sales for the last
//   6 months. All figures come from the Order collection, so they
//   always match the orders the supplier can see.
//
// The three pending buyer accounts from 2026-12-06 (sanaullah khan,
// James Bond, Test Buyer 12324) are left untouched by this change —
// the admin approves or rejects them from the admin panel, never
// automatically.

const express = require("express");
const Order = require("../models/Order");
const Product = require("../models/Product");
const User = require("../models/User");
const {
  authenticate,
  requireRole,
  requireAdmin,
  requireApprovedSupplier,
} = require("../middleware/auth");

const router = express.Router();

router.use(authenticate, requireRole("supplier", "admin"), requireApprovedSupplier);

// Low stock means 10 packs or fewer on hand. The dashboard lists
// these first so the supplier can reorder before a product runs out.
const LOW_STOCK_LIMIT = 10;

router.get("/dashboard", async (req, res) => {
  try {
    const [pendingBuyers, totalBuyers, pendingOrders, totalOrders, sales] =
      await Promise.all([
        User.countDocuments({ role: "buyer", status: "pending" }),
        User.countDocuments({ role: "buyer" }),
        Order.countDocuments({ status: "pending" }),
        Order.countDocuments(),
        Order.aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          { $group: { _id: null, total: { $sum: "$total" } } },
        ]),
      ]);
    const lowStock = await Product.find({ stock: { $lte: LOW_STOCK_LIMIT } })
      .sort({ stock: 1 })
      .limit(10);
    const recentOrders = await Order.find()
      .populate("buyer", "name businessName email")
      .sort({ createdAt: -1 })
      .limit(5);
    return res.json({
      pendingBuyers,
      totalBuyers,
      pendingOrders,
      totalOrders,
      totalSales: sales.length ? sales[0].total : 0,
      lowStock,
      recentOrders,
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load dashboard" });
  }
});

router.get("/buyers", async (req, res) => {
  try {
    const status = req.query.status || "pending";
    const filter = { role: "buyer" };
    if (status !== "all") {
      if (!["pending", "approved", "rejected"].includes(status)) {
        return res.status(400).json({ error: "Invalid buyer status" });
      }
      filter.status = status;
    }
    const buyers = await User.find(filter).sort({ createdAt: -1 });
    return res.json(buyers);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list buyers" });
  }
});

async function setAccountStatus(req, res, role, status) {
  try {
    const account = await User.findOne({
      _id: req.params.id,
      role,
    });
    if (!account) {
      return res.status(404).json({ error: `${role} not found` });
    }
    if (account.status === status) {
      return res
        .status(400)
        .json({ error: `This ${role} is already ${status}` });
    }
    account.status = status;
    await account.save();
    return res.json(account);
  } catch (err) {
    return res.status(500).json({ error: `Failed to update ${role}` });
  }
}

async function setBuyerStatus(req, res, status) {
  return setAccountStatus(req, res, "buyer", status);
}

router.post("/buyers/:id/approve", (req, res) =>
  setBuyerStatus(req, res, "approved")
);

router.post("/buyers/:id/reject", (req, res) =>
  setBuyerStatus(req, res, "rejected")
);

// --- Admin only: supplier applications and platform stats ---

router.get("/stats", requireAdmin, async (req, res) => {
  try {
    const [
      pendingSuppliers,
      totalSuppliers,
      pendingBuyers,
      totalBuyers,
      totalOrders,
      totalProducts,
      revenue,
    ] = await Promise.all([
      User.countDocuments({ role: "supplier", status: "pending" }),
      User.countDocuments({ role: "supplier" }),
      User.countDocuments({ role: "buyer", status: "pending" }),
      User.countDocuments({ role: "buyer" }),
      Order.countDocuments(),
      Product.countDocuments(),
      Order.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        { $group: { _id: null, total: { $sum: "$total" } } },
      ]),
    ]);
    return res.json({
      pendingSuppliers,
      totalSuppliers,
      pendingBuyers,
      totalBuyers,
      totalOrders,
      totalProducts,
      totalRevenue: revenue.length ? revenue[0].total : 0,
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load admin stats" });
  }
});

router.get("/suppliers", requireAdmin, async (req, res) => {
  try {
    const status = req.query.status || "pending";
    const filter = { role: "supplier" };
    if (status !== "all") {
      if (!["pending", "approved", "rejected"].includes(status)) {
        return res.status(400).json({ error: "Invalid supplier status" });
      }
      filter.status = status;
    }
    const suppliers = await User.find(filter).sort({ createdAt: -1 });
    return res.json(suppliers);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list suppliers" });
  }
});

router.post("/suppliers/:id/approve", requireAdmin, (req, res) =>
  setAccountStatus(req, res, "supplier", "approved")
);

router.post("/suppliers/:id/reject", requireAdmin, (req, res) =>
  setAccountStatus(req, res, "supplier", "rejected")
);

// Admin only: permanently delete a buyer or supplier account.
// A buyer with orders cannot be deleted (order history must stay
// intact) — reject them instead. The last approved supplier also
// cannot be deleted, or nobody could run the shop.
async function deleteAccount(req, res, role) {
  try {
    const account = await User.findOne({ _id: req.params.id, role });
    if (!account) return res.status(404).json({ error: `${role} not found` });
    if (role === "buyer") {
      const orders = await Order.countDocuments({ buyer: account._id });
      if (orders > 0) {
        return res.status(409).json({
          error: "This buyer has orders and cannot be deleted. Reject the account instead.",
        });
      }
    }
    if (role === "supplier" && account.status === "approved") {
      const approved = await User.countDocuments({ role: "supplier", status: "approved" });
      if (approved <= 1) {
        return res.status(409).json({ error: "Cannot delete the only approved supplier" });
      }
    }
    await account.deleteOne();
    return res.json({ message: `${role} deleted` });
  } catch (err) {
    return res.status(500).json({ error: `Failed to delete ${role}` });
  }
}

router.delete("/buyers/:id", requireAdmin, (req, res) => deleteAccount(req, res, "buyer"));
router.delete("/suppliers/:id", requireAdmin, (req, res) => deleteAccount(req, res, "supplier"));

router.get("/orders", async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("buyer", "name businessName email")
      .populate("items.product", "name category packSize")
      .sort({ createdAt: -1 });
    return res.json(orders);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list orders" });
  }
});

router.get("/products", async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    return res.json(products);
  } catch (err) {
    return res.status(500).json({ error: "Failed to list products" });
  }
});

router.get("/analytics", async (req, res) => {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [sales, ordersByStatus, topProducts, topBuyers, monthly] =
      await Promise.all([
        Order.aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          {
            $group: {
              _id: null,
              totalSales: { $sum: "$total" },
              orderCount: { $sum: 1 },
            },
          },
        ]),
        Order.aggregate([
          { $group: { _id: "$status", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        Order.aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.product",
              packsSold: { $sum: "$items.qtyPacks" },
              revenue: { $sum: "$items.lineTotal" },
            },
          },
          { $sort: { packsSold: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "products",
              localField: "_id",
              foreignField: "_id",
              as: "product",
            },
          },
          { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
        ]),
        Order.aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          {
            $group: {
              _id: "$buyer",
              totalSpent: { $sum: "$total" },
              orderCount: { $sum: 1 },
            },
          },
          { $sort: { totalSpent: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "users",
              localField: "_id",
              foreignField: "_id",
              as: "buyer",
            },
          },
          { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
        ]),
        Order.aggregate([
          {
            $match: {
              status: { $ne: "cancelled" },
              createdAt: { $gte: sixMonthsAgo },
            },
          },
          {
            $group: {
              _id: {
                year: { $year: "$createdAt" },
                month: { $month: "$createdAt" },
              },
              total: { $sum: "$total" },
              count: { $sum: 1 },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
        ]),
      ]);

    return res.json({
      totalSales: sales.length ? sales[0].totalSales : 0,
      orderCount: sales.length ? sales[0].orderCount : 0,
      ordersByStatus: ordersByStatus.map((row) => ({
        status: row._id,
        count: row.count,
      })),
      topProducts: topProducts.map((row) => ({
        productId: row._id,
        name: row.product ? row.product.name : "Unknown product",
        category: row.product ? row.product.category : "",
        packsSold: row.packsSold,
        revenue: row.revenue,
      })),
      topBuyers: topBuyers.map((row) => ({
        buyerId: row._id,
        name: row.buyer
          ? row.buyer.businessName || row.buyer.name
          : "Unknown buyer",
        totalSpent: row.totalSpent,
        orderCount: row.orderCount,
      })),
      monthlySales: monthly.map((row) => ({
        month: `${row._id.year}-${String(row._id.month).padStart(2, "0")}`,
        total: row.total,
        count: row.count,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load analytics" });
  }
});

module.exports = router;
