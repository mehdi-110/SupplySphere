// Admin routes — supplier-only buyer approval, dashboard counts
// and sales analytics.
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
// GET  /api/admin/analytics
//   Total sales, orders by status, top 5 products by packs sold,
//   top 5 buyers by total spent, and monthly sales for the last
//   6 months. All figures come from the Order collection, so they
//   always match the orders the supplier can see.
//
// Every route here requires a supplier JWT (authenticate +
// requireRole("supplier")). Buyers get 403 on all of them.

const express = require("express");
const Order = require("../models/Order");
const Product = require("../models/Product");
const User = require("../models/User");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();

router.use(authenticate, requireRole("supplier"));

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

async function setBuyerStatus(req, res, status) {
  try {
    const buyer = await User.findOne({
      _id: req.params.id,
      role: "buyer",
    });
    if (!buyer) {
      return res.status(404).json({ error: "Buyer not found" });
    }
    if (buyer.status === status) {
      return res
        .status(400)
        .json({ error: `This buyer is already ${status}` });
    }
    buyer.status = status;
    await buyer.save();
    return res.json(buyer);
  } catch (err) {
    return res.status(500).json({ error: "Failed to update buyer" });
  }
}

router.post("/buyers/:id/approve", (req, res) =>
  setBuyerStatus(req, res, "approved")
);

router.post("/buyers/:id/reject", (req, res) =>
  setBuyerStatus(req, res, "rejected")
);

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
