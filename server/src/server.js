// SupplySphere backend entry point.
// Step 1 placeholder: Express app, MongoDB connection, routes and auth
// are added in Step 2 (backend models + auth).
// Run with: npm run dev (see docs/SETUP.md)

const express = require("express");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "supplysphere-server" });
});

app.listen(PORT, () => {
  console.log(`SupplySphere server listening on port ${PORT}`);
});
