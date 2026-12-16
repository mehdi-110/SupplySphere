// Recommended products — "Recommended for you" on the home and
// catalogue pages. Calls GET /api/ai/recommendations, which only
// approved buyers can use. Visitors and pending buyers see nothing
// here (the component renders null), so the page never promises
// recommendations it cannot show. Prices are shown only when the API
// includes them, same as the catalogue.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowRight,
  BadgePercent,
  CircleCheck,
  Hash,
  Lightbulb,
  LoaderCircle,
  Package,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import ProductImage from "./ProductImage";
import { categoryIcon, categoryLabel, formatMoney } from "../utils/money";

export default function Recommendations() {
  const { isApprovedBuyer } = useAuth();
  const location = useLocation();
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
        if (!cancelled)
          setItems(
            (Array.isArray(res.data) ? res.data : []).filter(
              (item) => item && item.product
            )
          );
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
      <h2 className="section-title">
        <Sparkles size={24} /> Picked for you
        {/* One "See all" for the whole section, and only off the
            catalogue page: on /catalogue it linked to the page the
            user was already on, under every card. */}
        {location.pathname !== "/catalogue" && (
          <Link to="/catalogue" style={{ marginLeft: "auto", fontSize: "0.95rem" }}>
            See all <ArrowRight size={15} />
          </Link>
        )}
      </h2>
      {loading && (
        <p className="loading-line">
          <LoaderCircle size={18} className="spin" /> Loading picks...
        </p>
      )}
      <div className="product-grid">
        {items.map(({ product, reason }) => {
          const CategoryIcon = categoryIcon(product.category);
          return (
            <article className="product-card" key={product._id}>
              <ProductImage product={product} />
              <div className="product-body">
                <p className="product-category">
                  <CategoryIcon size={14} /> {categoryLabel(product.category)}
                </p>
                <h3>{product.name}</h3>
                <ul className="product-facts">
                  <li>
                    <Package size={14} /> Pack of {product.packSize}
                  </li>
                  <li>
                    <Hash size={14} /> MOQ {product.moq}
                  </li>
                  <li className="stock-ok">
                    <CircleCheck size={14} /> {product.stock} in stock
                  </li>
                </ul>
                {product.pricePerPack !== undefined && (
                  <>
                    <p className="product-price">
                      {formatMoney(product.pricePerPack)} <small>/ pack</small>
                    </p>
                    <p>
                      <span className="badge gold-badge">
                        <BadgePercent size={14} /> Save up to 10% in bulk
                      </span>
                    </p>
                  </>
                )}
                <p className="muted">
                  <Lightbulb size={14} /> {reason}
                </p>
                <button
                  className="button"
                  type="button"
                  disabled={product.stock < product.moq}
                  onClick={() => addToCart(product)}
                >
                  <ShoppingCart size={18} /> Add {product.moq} packs
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
