// Cart summary: the lines in the cart, the Bulk Savings Calculator
// and the totals. The calculator uses the same tiers as the server
// (50+ packs 5%, 100+ packs 10%), so the total shown here is the total
// the server charges at checkout. Editing a quantity never goes below
// the product MOQ or above its stock.
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { formatMoney } from "../utils/money";

export default function Cart({ showCheckoutLink = true }) {
  const { items, totals, updateQty, removeFromCart } = useCart();

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-emoji">🛒</span>
        <h3>Your cart is empty</h3>
        <p>Add some packs first.</p>
        <Link className="button" to="/catalogue">
          🛍️ Browse the catalogue
        </Link>
      </div>
    );
  }

  return (
    <div className="cart">
      <ul className="cart-lines">
        {items.map((line) => (
          <li className="cart-line" key={line.product._id}>
            <div>
              <strong>📦 {line.product.name}</strong>
              <p className="muted">
                {formatMoney(line.product.pricePerPack)} per pack, pack of{" "}
                {line.product.packSize}, MOQ {line.product.moq} packs
              </p>
            </div>
            <div className="cart-line-controls">
              <label>
                Packs
                <input
                  type="number"
                  min={line.product.moq}
                  max={line.product.stock}
                  value={line.qtyPacks}
                  onChange={(e) =>
                    updateQty(line.product._id, Number(e.target.value))
                  }
                />
              </label>
              <p className="cart-line-total">
                {formatMoney(line.qtyPacks * line.product.pricePerPack)}
              </p>
              <button
                className="button button-link"
                type="button"
                onClick={() => removeFromCart(line.product._id)}
              >
                ❌ Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      {totals.discount > 0 && (
        <div className="savings-banner">
          🎉 You saved {formatMoney(totals.discount)} with bulk discount!
        </div>
      )}

      <div className="cart-totals">
        <p>
          <span>📦 Total packs</span>
          <span>{totals.totalPacks}</span>
        </p>
        <p>
          <span>Subtotal</span>
          <span>{formatMoney(totals.subtotal)}</span>
        </p>
        <p>
          <span>
            💰 Bulk discount ({Math.round(totals.rate * 100)}%)
          </span>
          <span>-{formatMoney(totals.discount)}</span>
        </p>
        {totals.rate === 0 && totals.totalPacks > 0 && (
          <p className="muted">
            ➕ Add {50 - totals.totalPacks} more packs for 5% off, or{" "}
            {100 - totals.totalPacks} more for 10% off.
          </p>
        )}
        <p className="cart-total">
          <span>Total</span>
          <span>{formatMoney(totals.total)}</span>
        </p>
      </div>

      {showCheckoutLink && (
        <Link className="button" to="/checkout">
          ✅ Go to checkout
        </Link>
      )}
    </div>
  );
}
