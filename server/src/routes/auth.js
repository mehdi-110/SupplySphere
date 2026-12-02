// Auth routes — business-account registration and login.
//
// POST /api/auth/register — creates a business account with status
// "pending". The buyer cannot see wholesale prices or order until a
// supplier approves the account. The first supplier account is created
// by the seed script (server/src/seed/seed.js), not by this route:
// registering here always creates a buyer.
// POST /api/auth/login — checks email + password, returns a JWT.
// GET  /api/auth/me — returns the logged-in user (password never sent).

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

router.post("/register", async (req, res) => {
  const { name, businessName, email, password, phone, address, businessType } =
    req.body || {};
  if (!name || !businessName || !email || !password || !businessType) {
    return res.status(400).json({
      error: "Name, business name, email, password and business type are required",
    });
  }
  if (!["retailer", "school", "office"].includes(businessType)) {
    return res
      .status(400)
      .json({ error: "Business type must be retailer, school or office" });
  }
  if (password.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters" });
  }
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists" });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      businessName,
      email: email.toLowerCase(),
      passwordHash,
      phone: phone || "",
      address: address || "",
      businessType,
      role: "buyer",
      status: "pending",
    });
    return res.status(201).json({
      message:
        "Business account created. It is pending approval; wholesale prices and ordering unlock after the supplier approves it.",
      user,
      token: signToken(user),
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to register account" });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }
  try {
    const user = await User.findOne({ email: email.toLowerCase() }).select(
      "+passwordHash"
    );
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    return res.json({ user: user.toJSON(), token: signToken(user) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to log in" });
  }
});

router.get("/me", authenticate, (req, res) => {
  return res.json({ user: req.user });
});

module.exports = router;
