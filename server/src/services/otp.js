// Email OTP (one-time passcode) service.
//
// Rules:
// - Code: 6 digits, generated with crypto.randomInt (not Math.random).
// - Lifetime: 10 minutes (OTP_TTL_MS).
// - Storage: only the SHA-256 hash of the code is stored (see
//   models/OtpCode.js). The plain code exists only in memory and in
//   the email sent to the user.
// - Attempts: at most 5 wrong guesses per code (MAX_ATTEMPTS). After
//   that the code is locked and a new one must be requested.
// - Rate limit: 1 code per minute per email per purpose
//   (RESEND_DELAY_MS). Requesting again sooner returns a 429-style
//   result with retryAfterSeconds.
// - Single use: a verified code is marked verified and the route that
//   consumes it (register / reset-password) deletes it.
//
// All functions return plain result objects ({ ok, ... }) and never
// throw for expected failures, so routes can map them to HTTP codes.

const crypto = require("crypto");
const OtpCode = require("../models/OtpCode");

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_DELAY_MS = 60 * 1000; // 1 code per minute per email
const MAX_ATTEMPTS = 5;

function hashCode(code) {
  return crypto.createHash("sha256").update(String(code)).digest("hex");
}

function generateCode() {
  // 6 digits, first digit never 0, so the code is always 6 characters.
  return String(crypto.randomInt(100000, 1000000));
}

// Create a new code for (email, purpose) and return the plain code so
// the caller can email it. Returns { ok: false, retryAfterSeconds }
// when the last code for this email + purpose is less than a minute old.
async function createOtp(email, purpose) {
  const normalizedEmail = email.toLowerCase();
  const latest = await OtpCode.findOne({
    email: normalizedEmail,
    purpose,
  }).sort({ createdAt: -1 });
  if (latest) {
    const ageMs = Date.now() - new Date(latest.createdAt).getTime();
    if (ageMs < RESEND_DELAY_MS) {
      return {
        ok: false,
        reason: "rate_limited",
        retryAfterSeconds: Math.ceil((RESEND_DELAY_MS - ageMs) / 1000),
      };
    }
  }
  const code = generateCode();
  await OtpCode.create({
    email: normalizedEmail,
    purpose,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
    attempts: 0,
    verified: false,
  });
  return { ok: true, code };
}

// Check a code without consuming it. Returns:
//   { ok: true, record }            — code matches, not expired, not locked
//   { ok: false, reason }           — "not_found" | "expired" | "locked"
//                                     | "incorrect" (with attemptsLeft)
// A wrong guess increments attempts; the 5th wrong guess locks the code.
async function checkOtp(email, code, purpose) {
  const normalizedEmail = email.toLowerCase();
  const record = await OtpCode.findOne({
    email: normalizedEmail,
    purpose,
  })
    .sort({ createdAt: -1 })
    .select("+codeHash");
  if (!record) {
    return { ok: false, reason: "not_found" };
  }
  if (record.verified) {
    return { ok: true, record, alreadyVerified: true };
  }
  if (record.expiresAt < new Date()) {
    return { ok: false, reason: "expired" };
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    return { ok: false, reason: "locked" };
  }
  if (hashCode(code) !== record.codeHash) {
    record.attempts += 1;
    await record.save();
    return {
      ok: false,
      reason: "incorrect",
      attemptsLeft: Math.max(0, MAX_ATTEMPTS - record.attempts),
    };
  }
  return { ok: true, record };
}

// Verify a code and mark it verified. Used by POST /verify-otp.
async function verifyOtp(email, code, purpose) {
  const checked = await checkOtp(email, code, purpose);
  if (!checked.ok) {
    return checked;
  }
  if (checked.alreadyVerified) {
    return { ok: true, record: checked.record };
  }
  checked.record.verified = true;
  checked.record.verifiedAt = new Date();
  await checked.record.save();
  return { ok: true, record: checked.record };
}

// Has this email a verified, unexpired code for this purpose?
// Used by POST /register so signup only completes after the email
// was verified. Does not consume the code — the caller deletes it.
async function hasVerifiedOtp(email, purpose) {
  const record = await OtpCode.findOne({
    email: email.toLowerCase(),
    purpose,
    verified: true,
  }).sort({ verifiedAt: -1 });
  if (!record) {
    return null;
  }
  if (record.expiresAt < new Date()) {
    return null;
  }
  return record;
}

// Delete every code for (email, purpose). Called after the code has
// been consumed (account created / password reset) so it cannot be
// reused.
async function consumeOtp(email, purpose) {
  await OtpCode.deleteMany({ email: email.toLowerCase(), purpose });
}

module.exports = {
  OTP_TTL_MS,
  RESEND_DELAY_MS,
  MAX_ATTEMPTS,
  createOtp,
  checkOtp,
  verifyOtp,
  hasVerifiedOtp,
  consumeOtp,
};
