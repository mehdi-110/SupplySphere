// Recommended products — "Recommended for you" on the home and
// catalogue pages. Calls GET /api/ai/recommendations, which only
// approved buyers can use. Visitors and pending buyers see nothing
// here (the component renders null), so the page never promises
// recommendations it cannot show. Prices are shown only when the API
// includes them, same as the catalogue.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import ProductImage from "./ProductImage";
import { categoryEmoji, categoryLabel, formatMoney } from "../utils/money";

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
      <h2 className="section-title">🤖 Picked for you</h2>
      {loading && <p>✨ Loading picks...</p>}
      <div className="product-grid">
        {items.map(({ product, reason }) => (
          <article className="product-card" key={product._id}>
            <ProductImage product={product} />
            <div className="product-body">
              <p className="product-category">
                {categoryEmoji(product.category)} {categoryLabel(product.category)}
              </p>
              <h3>{product.name}</h3>
              <ul className="product-facts">
                <li>📦 Pack of {product.packSize}</li>
                <li>🔢 MOQ {product.moq}</li>
                <li>✅ {product.stock} in stock</li>
              </ul>
              {product.pricePerPack !== undefined && (
                <>
                  <p className="product-price">
                    {formatMoney(product.pricePerPack)} <small>/ pack</small>
                  </p>
                  <p>
                    <span className="badge gold-badge">
                      💰 Save up to 10% in bulk
                    </span>
                  </p>
                </>
              )}
              <p className="muted">💡 {reason}</p>
              <button
                className="button"
                type="button"
                disabled={product.stock < product.moq}
                onClick={() => addToCart(product)}
              >
                🛒 Add {product.moq} packs
              </button>
              <p>
                <Link to="/catalogue">See all →</Link>
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
