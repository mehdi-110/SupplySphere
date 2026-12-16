// SupplySphere backend entry point.
//
// Express app, MongoDB connection and API routes.
// Run with: npm run dev (see docs/SETUP.md)
// Health check: GET /api/health

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const authRoutes = require("./routes/auth");
const productRoutes = require("./routes/products");
const categoryRoutes = require("./routes/categories");
const orderRoutes = require("./routes/orders");
const invoiceRoutes = require("./routes/invoices");
const paymentRoutes = require("./routes/payments");
const adminRoutes = require("./routes/admin");
const aiRoutes = require("./routes/ai");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());
// Form bodies: PayFast posts its IPN result as a form, not JSON.
app.use(express.urlencoded({ extended: false }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "supplysphere-server" });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);

// 404 for unknown API paths.
app.use("/api", (req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// Generic error handler — never leak stack traces to the client.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is not set. Copy .env.example to .env first.");
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  // WhatsApp notifications start only when WHATSAPP_ENABLED=true
  // (see services/whatsapp.js). A failed start never blocks the server.
  require("./services/whatsapp")
    .init()
    .catch((err) => console.error("WhatsApp init failed:", err.message));
  app.listen(PORT, () => {
    console.log(`SupplySphere server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
