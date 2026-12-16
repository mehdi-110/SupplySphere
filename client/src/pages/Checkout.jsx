// Checkout page: reviews the cart, takes a shipping address, picks a
// payment method and places the order with POST /api/orders. The
// server re-checks stock and MOQ for every line and prices lines at
// current prices, so a 400 response here means the order could not be
// placed as built — its message is shown and the cart is kept so the
// buyer can fix it. After the order is placed the buyer goes to the
// order page, where the payment step for the chosen method is shown.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, LoaderCircle, ShoppingBag } from "lucide-react";
import api, { apiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import Cart from "../components/Cart";
import PaymentMethodPicker from "../components/PaymentMethodPicker";

export default function Checkout() {
  const { user } = useAuth();
  const { items, clearCart } = useCart();
  const navigate = useNavigate();
  const [shippingAddress, setShippingAddress] = useState(
    (user && user.address) || ""
  );
  const [paymentMethod, setPaymentMethod] = useState("payfast");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/orders", {
        items: items.map((line) => ({
          product: line.product._id,
          qtyPacks: line.qtyPacks,
        })),
        shippingAddress,
        paymentMethod,
      });
      clearCart();
      navigate(`/orders/${res.data._id}?pay=1`);
    } catch (err) {
      setError(apiErrorMessage(err, "Checkout failed"));
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <div>
        <h1 className="page-title">
          <ShoppingBag size={26} /> Checkout
        </h1>
        <Cart />
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">
        <ShoppingBag size={26} /> Checkout
      </h1>
      {error && <p className="error">{error}</p>}
      <Cart showCheckoutLink={false} />
      <form onSubmit={handleSubmit} className="checkout-form">
        <label>
          Shipping address <span className="req-star" aria-hidden="true">*</span>
          <textarea
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
            rows={3}
            required
          />
        </label>
        <fieldset className="checkout-payment">
          <legend>Payment method</legend>
          <PaymentMethodPicker
            value={paymentMethod}
            onChange={setPaymentMethod}
            disabled={busy}
          />
          <p className="muted">
            PayFast pays online by card, JazzCash, Easypaisa or bank
            account. JazzCash, Easypaisa and bank transfer are paid
            manually with a transaction ID. Cash on delivery is paid
            when the order arrives.
          </p>
        </fieldset>
        <button className="button" type="submit" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle size={18} className="spin" /> Placing...
            </>
          ) : (
            <>
              <Check size={18} /> Place order
            </>
          )}
        </button>
      </form>
    </div>
  );
}
