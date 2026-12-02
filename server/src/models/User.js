// User model — business buyers and supplier staff.
//
// A buyer registers for a business account. The supplier approves it
// (status "approved") before the buyer can see wholesale prices or
// place orders. See middleware/auth.js (requireApprovedBuyer).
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
    passwordHash: {
      type: String,
      required: [true, "Password hash is required"],
      select: false,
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
      enum: ["buyer", "supplier"],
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
