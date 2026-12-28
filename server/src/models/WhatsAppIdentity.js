// WhatsApp LID -> phone mapping. Newer WhatsApp delivers direct
// chats from a privacy id (@lid) instead of the phone number, and
// resolving it live is intermittent. Once a LID is resolved to a
// real phone we remember it forever, so a known buyer is never
// treated as a stranger again.
const mongoose = require("mongoose");

const whatsappIdentitySchema = new mongoose.Schema(
  {
    lid: { type: String, required: true, unique: true, index: true },
    phone: { type: String, required: true, index: true },
    source: { type: String, default: "" },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model("WhatsAppIdentity", whatsappIdentitySchema);
