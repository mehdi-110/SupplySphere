// Payment methods offered at checkout, and the supplier's manual
// payment details (JazzCash / Easypaisa numbers and bank account).
//
// Online card and wallet payments go through PayFast, which is the
// Pakistani gateway that offers JazzCash, Easypaisa, debit/credit
// cards and bank accounts inside one checkout. JazzCash, Easypaisa
// and bank transfer can also be paid directly by the buyer: the buyer
// sends the money to the number/account below and submits the
// transaction ID, and supplier staff verify it before the payment
// counts. Cash on delivery needs no advance payment at all.
//
// The manual details below are payment-receiving details — they are
// meant to be shown to buyers — and come from env only (see
// server/.env.example). They are placeholders until the supplier
// fills in their real numbers.

const PAYMENT_METHODS = [
  {
    id: "payfast",
    label: "PayFast",
    description:
      "Pay online by card, JazzCash, Easypaisa or bank account on PayFast's secure checkout.",
    icon: "CreditCard",
    online: true,
  },
  {
    id: "jazzcash",
    label: "JazzCash",
    description:
      "Send the amount to the supplier's JazzCash number, then submit your transaction ID.",
    icon: "Smartphone",
    online: false,
  },
  {
    id: "easypaisa",
    label: "Easypaisa",
    description:
      "Send the amount to the supplier's Easypaisa number, then submit your transaction ID.",
    icon: "Smartphone",
    online: false,
  },
  {
    id: "bank-transfer",
    label: "Bank Transfer",
    description:
      "Transfer the amount to the supplier's bank account, then submit your transaction reference.",
    icon: "Landmark",
    online: false,
  },
  {
    id: "cod",
    label: "Cash on Delivery",
    description:
      "Pay in cash when your order is delivered. No advance payment needed.",
    icon: "Banknote",
    online: false,
  },
];

const METHOD_IDS = PAYMENT_METHODS.map((method) => method.id);

function isValidMethodId(id) {
  return METHOD_IDS.includes(id);
}

function methodLabel(id) {
  const method = PAYMENT_METHODS.find((item) => item.id === id);
  return method ? method.label : id;
}

// Supplier's receiving details for manual payments. Empty strings
// mean "not set yet" — the frontend then tells the buyer to ask the
// supplier for the number instead of showing a blank.
function manualDetails() {
  return {
    jazzcashNumber: (process.env.PAYMENT_JAZZCASH_NUMBER || "").trim(),
    easypaisaNumber: (process.env.PAYMENT_EASYPAISA_NUMBER || "").trim(),
    bankName: (process.env.PAYMENT_BANK_NAME || "").trim(),
    bankAccountTitle: (process.env.PAYMENT_BANK_ACCOUNT_TITLE || "").trim(),
    bankAccountNumber: (process.env.PAYMENT_BANK_ACCOUNT_NUMBER || "").trim(),
  };
}

module.exports = {
  PAYMENT_METHODS,
  METHOD_IDS,
  isValidMethodId,
  methodLabel,
  manualDetails,
};
