// Payment method picker — the same list the server offers at
// GET /api/payments/methods, with Lucide icons. PayFast is the online
// gateway (card, JazzCash, Easypaisa and bank account inside one
// checkout); JazzCash, Easypaisa and bank transfer are paid manually
// and submitted with a transaction ID; cash on delivery needs no
// advance payment. Stripe and PayPal are not offered: Stripe does
// not support merchant accounts in Pakistan and PayPal does not let
// Pakistani accounts receive payments.
import { Banknote, CreditCard, Landmark, Smartphone } from "lucide-react";

export const PAYMENT_METHODS = [
  {
    id: "payfast",
    label: "PayFast",
    description: "Pay online by card, JazzCash, Easypaisa or bank account.",
    Icon: CreditCard,
  },
  {
    id: "jazzcash",
    label: "JazzCash",
    description: "Send to the supplier's JazzCash number, then submit the transaction ID.",
    Icon: Smartphone,
  },
  {
    id: "easypaisa",
    label: "Easypaisa",
    description: "Send to the supplier's Easypaisa number, then submit the transaction ID.",
    Icon: Smartphone,
  },
  {
    id: "bank-transfer",
    label: "Bank Transfer",
    description: "Transfer to the supplier's bank account, then submit the reference.",
    Icon: Landmark,
  },
  {
    id: "cod",
    label: "Cash on Delivery",
    description: "Pay in cash when your order is delivered.",
    Icon: Banknote,
  },
];

export function paymentMethodLabel(id) {
  const method = PAYMENT_METHODS.find((item) => item.id === id);
  return method ? method.label : id;
}

export default function PaymentMethodPicker({ value, onChange, disabled }) {
  return (
    <div className="payment-methods" role="radiogroup" aria-label="Payment method">
      {PAYMENT_METHODS.map(({ id, label, description, Icon }) => (
        <label
          key={id}
          className={`payment-method-card${value === id ? " selected" : ""}`}
        >
          <input
            type="radio"
            name="payment-method"
            value={id}
            checked={value === id}
            disabled={disabled}
            onChange={() => onChange(id)}
          />
          <span className="payment-method-icon">
            <Icon size={22} />
          </span>
          <span className="payment-method-text">
            <strong>{label}</strong>
            <span>{description}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
