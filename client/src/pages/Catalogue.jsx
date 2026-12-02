// Catalogue page: the wholesale product list from GET /api/products.
// Prices are only included by the API for approved buyers and supplier
// staff, so this page must never invent a price: when pricePerPack is
// missing it says so plainly. Adding to the cart is only possible for
// approved buyers, and the quantity always starts at the MOQ.
import { useEffect, useMemo, useState } from "react";
import api, { apiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import Recommendations from "../components/Recommendations";
import { CATEGORIES, categoryLabel, formatMoney } from "../utils/money";

export default function Catalogue() {
  const { isApprovedBuyer, isLoggedIn, user } = useAuth();
  const { addToCart, items } = useCart();
  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addedId, setAddedId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = category === "all" ? {} : { category };
    api
      .get("/products", { params })
      .then((res) => {
        if (!cancelled) setProducts(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, "Failed to load the catalogue"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  // Categories actually present in the loaded products, so the filter
  // can never offer a category the API does not return.
  const availableCategories = useMemo(() => {
    const found = [...new Set(products.map((p) => p.category))];
    return CATEGORIES.filter((c) => found.includes(c));
  }, [products]);

  function cartQty(productId) {
    const line = items.find((l) => l.product._id === productId);
    return line ? line.qtyPacks : 0;
  }

  function handleAdd(product) {
    addToCart(product);
    setAddedId(product._id);
    setTimeout(() => setAddedId(null), 1500);
  }

  return (
    <div>
      <h1>Catalogue</h1>
      {!isLoggedIn && (
        <p className="notice">
          You can browse the catalogue without an account. Log in with an
          approved business account to see wholesale prices and order.
        </p>
      )}
      {isLoggedIn && user && user.status === "pending" && (
        <p className="notice">
          Your business account is pending approval. Wholesale prices and
          ordering unlock once the supplier approves it.
        </p>
      )}
      {isLoggedIn && user && user.status === "rejected" && (
        <p className="error">
          Your business account was not approved. Please contact the supplier.
        </p>
      )}

      <div className="filter-row">
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Recommendations />

      {loading && <p>Loading the catalogue...</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !error && products.length === 0 && (
        <p>No products in this category yet.</p>
      )}

      <div className="product-grid">
        {products.map((product) => {
          const inCart = cartQty(product._id);
          const canOrder = isApprovedBuyer;
          return (
            <article className="product-card" key={product._id}>
              <p className="product-category">{categoryLabel(product.category)}</p>
              <h3>{product.name}</h3>
              <p>{product.description}</p>
              <ul className="product-facts">
                <li>Pack size: {product.packSize} units</li>
                <li>Stock: {product.stock} packs</li>
                <li>Minimum order: {product.moq} packs</li>
              </ul>
              {product.pricePerPack !== undefined ? (
                <p className="product-price">
                  {formatMoney(product.pricePerPack)} per pack
                </p>
              ) : (
                <p className="product-price-hidden">
                  Login and get approved to see the wholesale price.
                </p>
              )}
              {canOrder ? (
                <button
                  className="button"
                  type="button"
                  disabled={product.stock < product.moq}
                  onClick={() => handleAdd(product)}
                >
                  {product.stock < product.moq
                    ? "Out of stock"
                    : addedId === product._id
                      ? "Added to cart"
                      : `Add ${product.moq} packs to cart`}
                </button>
              ) : (
                <p className="muted">
                  Ordering needs an approved business account.
                </p>
              )}
              {inCart > 0 && <p className="muted">In your cart: {inCart} packs</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
