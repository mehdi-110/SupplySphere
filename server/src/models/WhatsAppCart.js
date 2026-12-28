// WhatsApp chatbot cart/session — one document per phone number.
// Persists the chat cart and the current conversation step so a
// server restart does not lose a buyer's cart mid-checkout.
const mongoose = require("mongoose");

const whatsappCartSchema = new mongoose.Schema(
  {
    // Normalized international digits, e.g. 923001234567.
    phone: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        qtyPacks: { type: Number, required: true, min: 1 },
        _id: false,
      },
    ],
    // Conversation step: menu | catalogue | await_qty | checkout_address |
    // checkout_payment | checkout_confirm | track_pick | cancel_pick |
    // cancel_confirm
    step: { type: String, default: "menu" },
    // Preferred reply language: en | roman_urdu | urdu
    language: { type: String, default: "roman_urdu" },
    stepData: { type: mongoose.Schema.Types.Mixed, default: {} },
    // Product ids in the order last shown, so "add 2 x 5" / a bare
    // number resolves to the same product the buyer saw.
    lastCatalogue: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    // Last conversation turns for the AI agent's context
    // ("us ke 10 packs dal do" follow-ups). Capped in code.
    history: [
      {
        role: { type: String, enum: ["user", "assistant"], required: true },
        text: { type: String, required: true },
        _id: false,
      },
    ],
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model("WhatsAppCart", whatsappCartSchema);
