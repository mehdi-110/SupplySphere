// User model — business buyers, supplier staff and the admin.
//
// A buyer registers for a business account. The supplier approves it
// (status "approved") before the buyer can see wholesale prices or
// place orders. See middleware/auth.js (requireApprovedBuyer).
// A supplier applies via POST /api/auth/register-supplier and is
// "pending" until the admin approves them; a pending supplier cannot
// use any supplier route (see requireApprovedSupplier). The single
// admin account is created by the seed script
// (server/src/seed/seed.js) and approves suppliers and buyers.
// passwordHash is never returned in queries: it is excluded from the
// schema's default selection (select: false) and from toJSON output.

const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    businessName: {
      type: String,
      required: [true, "Business name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    // Hashed with bcryptjs in routes/auth.js. Never store a plain password.
    // select: false keeps it out of query results unless explicitly asked for.
    // Nullable: Google-only accounts have no password until the owner
    // sets one via the forgot-password (email OTP) flow. Password login
    // rejects accounts with a null passwordHash — see routes/auth.js.
    passwordHash: {
      type: String,
      default: null,
      select: false,
    },
    // Google account id (the "sub" claim of the verified Google ID
    // token). Set only for accounts created or linked via Google
    // Sign-In. Never trust a client-sent Google id — it comes from the
    // token Google signed, verified server-side in routes/auth.js.
    googleId: {
      type: String,
      default: null,
      index: true,
    },
    // True when the email address has been proven to belong to the
    // owner: via a verified Google ID token (email_verified) or via a
    // verified email OTP. Password-only accounts created before Step 15
    // have this false; it does not block login or approval.
    emailVerified: {
      type: Boolean,
      default: false,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    address: {
      type: String,
      trim: true,
      default: "",
    },
    businessType: {
      type: String,
      enum: ["retailer", "school", "office"],
      required: [true, "Business type is required"],
    },
    role: {
      type: String,
      enum: ["buyer", "supplier", "admin"],
      default: "buyer",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
  },
  { timestamps: true }
);

// Never leak the password hash, even if a query selected it explicitly.
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  return obj;
};

module.exports = mongoose.model("User", userSchema);
