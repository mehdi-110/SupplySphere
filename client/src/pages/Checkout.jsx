// Checkout page: reviews the cart, takes a shipping address and
// places the order with POST /api/orders. The server re-checks stock
// and MOQ for every line and prices lines at current prices, so a
// 400 response here means the order could not be placed as built —
// its message is shown and the cart is kept so the buyer can fix it.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { apiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import Cart from "../components/Cart";

export default function Checkout() {
  const { user } = useAuth();
  const { items, clearCart } = useCart();
  const navigate = useNavigate();
  const [shippingAddress, setShippingAddress] = useState(
    (user && user.address) || ""
  );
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
      });
      clearCart();
      navigate(`/orders/${res.data._id}`);
    } catch (err) {
      setError(apiErrorMessage(err, "Checkout failed"));
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <div>
        <h1>Checkout</h1>
        <p>Your cart is empty, so there is nothing to check out.</p>
        <Cart />
      </div>
    );
  }

  return (
    <div>
      <h1>Checkout</h1>
      <p>
        Review your order below. Prices are charged at current prices and
        the server checks stock and minimum quantities again before the
        order is placed.
      </p>
      {error && <p className="error">{error}</p>}
      <Cart showCheckoutLink={false} />
      <form onSubmit={handleSubmit} className="checkout-form">
        <label>
          Shipping address
          <textarea
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
            rows={3}
            required
          />
        </label>
        <button className="button" type="submit" disabled={busy}>
          {busy ? "Placing order..." : "Place order"}
        </button>
      </form>
    </div>
  );
}
