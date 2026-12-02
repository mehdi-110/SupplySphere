// Auth middleware — JWT verification and role / approval gates.
//
// Every protected route uses `authenticate` first. It reads the JWT
// from the Authorization header ("Bearer <token>"), verifies it with
// JWT_SECRET, loads the user from the database and attaches it as
// req.user. A missing, expired or invalid token is rejected with 401.
//
// requireRole("supplier") allows only supplier staff. Buyers use
// requireRole("buyer"), or no role check when both roles are allowed.
//
// requireApprovedBuyer is the wholesale gate from the project brief:
// a buyer can only see wholesale prices and place orders after the
// supplier has approved the business account (status "approved").
// Supplier staff pass this gate automatically; pending or rejected
// buyers are rejected with 403.

const jwt = require("jsonwebtoken");
const User = require("../models/User");

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  User.findById(payload.id)
    .then((user) => {
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
      req.user = user;
      return next();
    })
    .catch(() => res.status(500).json({ error: "Failed to load user" }));
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "You do not have permission for this action" });
    }
    return next();
  };
}

// Wholesale gate: supplier staff always pass; buyers must be approved.
function requireApprovedBuyer(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  if (req.user.role === "supplier") {
    return next();
  }
  if (req.user.role === "buyer" && req.user.status === "approved") {
    return next();
  }
  return res.status(403).json({
    error:
      "Your business account is not approved yet. Wholesale prices and ordering unlock after supplier approval.",
  });
}

module.exports = { authenticate, requireRole, requireApprovedBuyer };
