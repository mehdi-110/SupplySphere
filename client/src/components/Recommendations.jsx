// Recommended products — "Recommended for you" on the home and
// catalogue pages. Calls GET /api/ai/recommendations, which only
// approved buyers can use. Visitors and pending buyers see nothing
// here (the component renders null), so the page never promises
// recommendations it cannot show. Prices are shown only when the API
// includes them, same as the catalogue.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { categoryLabel, formatMoney } from "../utils/money";

export default function Recommendations() {
  const { isApprovedBuyer } = useAuth();
  const { addToCart } = useCart();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isApprovedBuyer) return;
    let cancelled = false;
    setLoading(true);
    api
      .get("/ai/recommendations")
      .then((res) => {
        if (!cancelled) setItems(res.data || []);
      })
      .catch(() => {
        // Recommendations are a bonus, not a blocker: a failed load
        // hides the section instead of breaking the page.
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isApprovedBuyer]);

  if (!isApprovedBuyer || (!loading && items.length === 0)) {
    return null;
  }

  return (
    <section className="recommendations">
      <h2>Recommended for you</h2>
      {loading && <p>Loading recommendations...</p>}
      <div className="product-grid">
        {items.map(({ product, reason }) => (
          <article className="product-card" key={product._id}>
            <p className="product-category">{categoryLabel(product.category)}</p>
            <h3>{product.name}</h3>
            <p>{product.description}</p>
            <ul className="product-facts">
              <li>Pack size: {product.packSize} units</li>
              <li>Stock: {product.stock} packs</li>
              <li>Minimum order: {product.moq} packs</li>
            </ul>
            {product.pricePerPack !== undefined && (
              <p className="product-price">{formatMoney(product.pricePerPack)} per pack</p>
            )}
            <p className="muted">{reason}</p>
            <button
              className="button"
              type="button"
              disabled={product.stock < product.moq}
              onClick={() => addToCart(product)}
            >
              Add {product.moq} packs to cart
            </button>
            <p>
              <Link to="/catalogue">See all in the catalogue</Link>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
