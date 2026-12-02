// One-time passcode (OTP) records for email verification.
//
// Used for two purposes:
//   "signup" — verify the email address before a business account is created
//   "reset"  — verify the email address before a password reset
//
// Security rules (see services/otp.js):
// - The 6-digit code is NEVER stored in plain text. Only its SHA-256 hash
//   (codeHash) is stored, so a database leak does not reveal usable codes.
// - A code expires 10 minutes after it is created (expiresAt).
// - A code allows at most 5 verification attempts; after that it is locked.
// - A code is single-use: once verified it is marked verified, and the
//   route that consumes it (register / reset-password) deletes it.
// - Sending is rate limited to 1 code per minute per email (enforced in
//   services/otp.js, not here).

const mongoose = require("mongoose");

const otpCodeSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["signup", "reset"],
      required: true,
      index: true,
    },
    // SHA-256 hash of the 6-digit code. select: false keeps it out of
    // query results unless explicitly asked for.
    codeHash: { type: String, required: true, select: false },
    // No `index: true` here: the TTL index below covers this field.
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    verified: { type: Boolean, default: false },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Expired codes are removed automatically by MongoDB once expiresAt
// passes (plus the usual TTL sweep delay). Verified codes are deleted
// by the route that consumes them, so they do not linger either.
otpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("OtpCode", otpCodeSchema);
