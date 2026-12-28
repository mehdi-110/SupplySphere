// Auth routes — business-account registration and login.
//
// POST /api/auth/register — creates a business account with status
//   "pending". The buyer cannot see wholesale prices or order until a
//   supplier approves the account. The first supplier account is created
//   by the seed script (server/src/seed/seed.js), not by this route:
//   registering here always creates a buyer.
// POST /api/auth/register-supplier — a supplier applies for a supplier
//   account (name, business name, email, password, phone, address).
//   The account is created with role "supplier" and status "pending";
//   the admin approves it (POST /api/admin/suppliers/:id/approve)
//   before it can use any supplier route (requireApprovedSupplier).
//   Like buyer registration, email OTP verification is enforced when
//   email is configured.
// POST /api/auth/login — checks email + password, returns a JWT.
//   Google-only accounts (no passwordHash) cannot log in this way.
// POST /api/auth/google — Google Sign-In. The client sends the Google
//   ID token from Google Identity Services; the server verifies it
//   against Google (google-auth-library) and NEVER trusts a client-sent
//   email on its own. An existing account is logged in (and linked to
//   the Google id); a new account is created as a pending buyer, exactly
//   like normal registration — Google Sign-In never auto-approves.
// POST /api/auth/send-otp — email a 6-digit code (purpose "signup" or
//   "reset"). POST /api/auth/verify-otp — check a code and mark it
//   verified. POST /api/auth/reset-password — set a new password after
//   a verified OTP (the code may be supplied here instead of calling
//   verify-otp first). See docs/AUTH.md for the full flows.
// GET  /api/auth/me — returns the logged-in user (password never sent).
//
// Email OTP is required for signup only when email is configured
// (SMTP_USER is set). When SMTP is not configured the server keeps the
// previous behaviour — register works without an OTP — so local
// development and the existing test flow keep working; in production
// (SMTP configured) an unverified email cannot create an account.
// Password reset always needs a verified OTP, so it is unavailable
// until SMTP is configured.

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const { isEmailConfigured, sendOtpEmail } = require("../services/email");
const otpService = require("../services/otp");

const router = express.Router();

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const BUSINESS_TYPES = ["retailer", "school", "office"];
const EMAIL_RE = /^\S+@\S+\.\S+$/;


const PHONE_RE = /^03\d{9}$/;
function normalizePhone(value) {
  let digits = String(value || "").replace(/[\s\-()]/g, "");
  if (digits.startsWith("+92")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("92") && digits.length === 12) digits = "0" + digits.slice(2);
  return digits;
}
// Phone is mandatory and must be an 11-digit Pakistani mobile.
function phoneProblem(value) {
  if (!String(value || "").trim()) return "Phone number is required";
  if (!PHONE_RE.test(normalizePhone(value)))
    return "Phone number must be 11 digits (03xxxxxxxxx)";
  return null;
}

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function otpErrorResponse(res, result) {
  switch (result.reason) {
    case "not_found":
      return res.status(400).json({
        error: "No code was sent to this email, or it has already been used. Request a new code.",
      });
    case "expired":
      return res
        .status(400)
        .json({ error: "This code has expired. Request a new code." });
    case "locked":
      return res.status(429).json({
        error: "Too many wrong attempts. Request a new code.",
      });
    case "incorrect":
      return res.status(400).json({
        error: `Incorrect code. ${result.attemptsLeft} attempt(s) left.`,
      });
    default:
      return res.status(400).json({ error: "Invalid code" });
  }
}

router.post("/register", async (req, res) => {
  const { name, businessName, email, password, phone, address, businessType } =
    req.body || {};
  if (!name || !businessName || !email || !password || !businessType || !phone) {
    return res.status(400).json({
      error: "Name, business name, email, password, phone and business type are required",
    });
  }
  if (!BUSINESS_TYPES.includes(businessType)) {
    return res
      .status(400)
      .json({ error: "Business type must be retailer, school or office" });
  }
  if (password.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters" });
  }
  const regPhoneErr = phoneProblem(phone);
  if (regPhoneErr) return res.status(400).json({ error: regPhoneErr });
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists" });
    }
    // When email is configured, signup needs a verified OTP for this
    // email (purpose "signup"). The frontend sends the OTP first and
    // verifies it; this check is the server-side enforcement, so a
    // client cannot skip the step. When email is not configured (local
    // development), registration keeps working without an OTP.
    if (isEmailConfigured()) {
      const verified = await otpService.hasVerifiedOtp(
        email.toLowerCase(),
        "signup"
      );
      if (!verified) {
        return res.status(403).json({
          error:
            "Please verify your email address with the code we sent before creating the account.",
          code: "EMAIL_NOT_VERIFIED",
        });
      }
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      businessName,
      email: email.toLowerCase(),
      passwordHash,
      phone: normalizePhone(phone),
      address: address || "",
      businessType,
      role: "buyer",
      status: "pending",
      emailVerified: isEmailConfigured(),
    });
    // The OTP has served its purpose; delete it so it cannot be reused.
    await otpService.consumeOtp(email.toLowerCase(), "signup");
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

// Supplier application: creates a supplier account with status
// "pending". The admin approves it before it can use any supplier
// route. A supplier is a wholesale business, so businessType is
// recorded as "office" — the form does not ask for it.
// Email OTP verification is enforced exactly like buyer registration
// when email is configured.
router.post("/register-supplier", async (req, res) => {
  const { name, businessName, email, password, phone, address } =
    req.body || {};
  if (!name || !businessName || !email || !password || !phone) {
    return res.status(400).json({
      error: "Name, business name, email, password and phone are required",
    });
  }
  const supPhoneErr = phoneProblem(phone);
  if (supPhoneErr) return res.status(400).json({ error: supPhoneErr });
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
    if (isEmailConfigured()) {
      const verified = await otpService.hasVerifiedOtp(
        email.toLowerCase(),
        "signup"
      );
      if (!verified) {
        return res.status(403).json({
          error:
            "Please verify your email address with the code we sent before creating the account.",
          code: "EMAIL_NOT_VERIFIED",
        });
      }
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      businessName,
      email: email.toLowerCase(),
      passwordHash,
      phone: normalizePhone(phone),
      address: address || "",
      businessType: "office",
      role: "supplier",
      status: "pending",
      emailVerified: isEmailConfigured(),
    });
    await otpService.consumeOtp(email.toLowerCase(), "signup");
    return res.status(201).json({
      message:
        "Supplier application received. It is pending approval; supplier tools unlock after the admin approves it.",
      user,
      token: signToken(user),
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to register supplier" });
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
    // Google-only accounts have no password. Tell the owner to use
    // Google Sign-In (or set a password via forgot-password) instead
    // of failing with a generic message that hides the reason.
    if (!user.passwordHash) {
      return res.status(401).json({
        error:
          "This account was created with Google Sign-In and has no password. Use Continue with Google, or set a password via Forgot password.",
      });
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

// Google Sign-In (Google Identity Services ID-token flow).
// The client sends ONLY the ID token Google issued. The server verifies
// the token signature, audience (GOOGLE_CLIENT_ID) and expiry with
// Google's library, then takes name/email/Google id from the verified
// payload — never from any other client-sent field.
router.post("/google", async (req, res) => {
  const { idToken, businessName, businessType } = req.body || {};
  if (!idToken) {
    return res.status(400).json({ error: "Google sign-in token is required" });
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(503).json({
      error:
        "Google Sign-In is not configured on this server. Set GOOGLE_CLIENT_ID first.",
    });
  }
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch (err) {
    return res
      .status(401)
      .json({ error: "Google sign-in failed. Please try again." });
  }
  if (!payload || !payload.email_verified || !payload.email || !payload.sub) {
    return res.status(401).json({
      error: "Google could not verify this email address.",
    });
  }
  const email = payload.email.toLowerCase();
  try {
    let user = await User.findOne({ email });
    if (user) {
      // Link the Google id to the existing account (first Google
      // sign-in) and mark the email verified — Google has proven it.
      // A supplier account can also sign in this way; role/status are
      // never changed by Google Sign-In.
      if (!user.googleId) {
        user.googleId = payload.sub;
      }
      user.emailVerified = true;
      await user.save();
      return res.json({
        user: user.toJSON(),
        token: signToken(user),
        message:
          user.role === "buyer" && user.status !== "approved"
            ? "Signed in with Google. Your business account is pending approval; wholesale prices and ordering unlock after the supplier approves it."
            : "Signed in with Google.",
      });
    }
    // New account: a buyer needs business details, which Google does
    // not provide. The frontend collects them and retries with the
    // same ID token. This is NOT auto-approval: status stays pending.
    if (!businessName || !businessType) {
      return res.status(400).json({
        error:
          "Business name and business type are needed to create your business account.",
        code: "NEEDS_BUSINESS_DETAILS",
      });
    }
    if (!BUSINESS_TYPES.includes(businessType)) {
      return res
        .status(400)
        .json({ error: "Business type must be retailer, school or office" });
    }
    user = await User.create({
      name: payload.name || email.split("@")[0],
      businessName,
      email,
      passwordHash: null,
      googleId: payload.sub,
      emailVerified: true,
      phone: "",
      address: "",
      businessType,
      role: "buyer",
      status: "pending",
    });
    return res.status(201).json({
      message:
        "Business account created with Google. It is pending approval; wholesale prices and ordering unlock after the supplier approves it.",
      user,
      token: signToken(user),
    });
  } catch (err) {
    return res.status(500).json({ error: "Google sign-in failed" });
  }
});

// Send a 6-digit email OTP. Body: { email, purpose } where purpose is
// "signup" or "reset".
router.post("/send-otp", async (req, res) => {
  const { email, purpose } = req.body || {};
  if (!email || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "A valid email address is required" });
  }
  if (!["signup", "reset"].includes(purpose)) {
    return res
      .status(400)
      .json({ error: "Purpose must be signup or reset" });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({
      error:
        "Email is not configured on this server, so verification codes cannot be sent yet.",
    });
  }
  try {
    const normalizedEmail = email.toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (purpose === "signup" && existing) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists" });
    }
    if (purpose === "reset" && !existing) {
      return res
        .status(404)
        .json({ error: "No account exists with this email address" });
    }
    const created = await otpService.createOtp(normalizedEmail, purpose);
    if (!created.ok) {
      return res.status(429).json({
        error: `Please wait ${created.retryAfterSeconds} second(s) before requesting a new code.`,
        retryAfterSeconds: created.retryAfterSeconds,
      });
    }
    const sent = await sendOtpEmail(normalizedEmail, created.code, purpose, {
      ip: req.ip,
      requestedAt: new Date(),
    });
    if (!sent.ok) {
      return res
        .status(502)
        .json({ error: "Failed to send the verification code. Please try again." });
    }
    return res.json({
      message: "Verification code sent. It expires in 10 minutes.",
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to send verification code" });
  }
});

// Verify a 6-digit email OTP. Body: { email, code, purpose }.
router.post("/verify-otp", async (req, res) => {
  const { email, code, purpose } = req.body || {};
  if (!email || !code || !["signup", "reset"].includes(purpose)) {
    return res
      .status(400)
      .json({ error: "Email, code and purpose (signup or reset) are required" });
  }
  try {
    const result = await otpService.verifyOtp(email.toLowerCase(), code, purpose);
    if (!result.ok) {
      return otpErrorResponse(res, result);
    }
    return res.json({ message: "Code verified." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to verify code" });
  }
});

// Reset the password after a verified OTP. Body:
// { email, code, newPassword }. The code may be supplied here even if
// POST /verify-otp was not called first — it is checked the same way —
// but a code that was already verified is accepted too. The code is
// consumed (deleted) on success so it cannot be reused.
router.post("/reset-password", async (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (!email || !code || !newPassword) {
    return res
      .status(400)
      .json({ error: "Email, code and a new password are required" });
  }
  if (newPassword.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters" });
  }
  try {
    const normalizedEmail = email.toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res
        .status(404)
        .json({ error: "No account exists with this email address" });
    }
    const checked = await otpService.checkOtp(normalizedEmail, code, "reset");
    if (!checked.ok) {
      return otpErrorResponse(res, checked);
    }
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.emailVerified = true;
    await user.save();
    await otpService.consumeOtp(normalizedEmail, "reset");
    return res.json({
      message: "Password reset. You can now log in with your new password.",
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to reset password" });
  }
});

router.get("/me", authenticate, (req, res) => {
  return res.json({ user: req.user });
});

// PUT /api/auth/me — update own profile. Only name, businessName,
// phone, address and businessType are editable; email, role and
// status can never be changed here (approval stays with supplier/admin).
router.put("/me", authenticate, async (req, res) => {
  const { name, businessName, phone, address, businessType } = req.body || {};
  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: "Name is required" });
  }
  if (businessName !== undefined && !String(businessName).trim()) {
    return res.status(400).json({ error: "Business name is required" });
  }
  if (businessType !== undefined && !BUSINESS_TYPES.includes(businessType)) {
    return res
      .status(400)
      .json({ error: "Business type must be retailer, school or office" });
  }
  const profPhoneErr = phoneProblem(phone);
  if (profPhoneErr) return res.status(400).json({ error: profPhoneErr });
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (name !== undefined) user.name = String(name).trim();
    if (businessName !== undefined) user.businessName = String(businessName).trim();
    user.phone = normalizePhone(phone);
    if (address !== undefined) user.address = String(address).trim();
    if (businessType !== undefined) user.businessType = businessType;
    await user.save();
    return res.json({ user, message: "Profile updated" });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update profile" });
  }
});

// POST /api/auth/change-password — verify current password, set new one.
router.post("/change-password", authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res
      .status(400)
      .json({ error: "Current and new password are required" });
  }
  if (newPassword.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters" });
  }
  try {
    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!user || !user.passwordHash) {
      return res
        .status(400)
        .json({ error: "This account has no password. Use forgot password to set one." });
    }
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();
    return res.json({ message: "Password changed" });
  } catch (err) {
    return res.status(500).json({ error: "Failed to change password" });
  }
});

module.exports = router;

