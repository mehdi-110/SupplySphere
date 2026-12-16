// Catalogue page: the wholesale product list from GET /api/products.
// Prices are only included by the API for approved buyers and supplier
// staff, so this page must never invent a price: when pricePerPack is
// missing it says so plainly. Adding to the cart is only possible for
// approved buyers. Each card has a quantity picker: the chosen packs
// start at the MOQ, never go below it and never above available stock
// (the same MOQ..stock rule the cart enforces), and the Add button adds
// exactly the chosen amount.
// Visual first: real product photos, icon category chips, badges —
// no long descriptions.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  TriangleAlert,
  BadgePercent,
  Check,
  CircleCheck,
  Hash,
  LayoutGrid,
  Lock,
  Minus,
  Package,
  PackageSearch,
  Plus,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import api, { apiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import Recommendations from "../components/Recommendations";
import { useCategories } from "../utils/categories";
import ProductImage from "../components/ProductImage";
import {
  categoryIcon,
  categoryLabel,
  formatMoney,
} from "../utils/money";

// Same rule as the cart's clampQty: a quantity is always a whole number
// of packs, never below the MOQ and never above available stock.
function clampPickerQty(product, qty) {
  const moq = Number(product.moq) || 0;
  const stock = Number(product.stock);
  const wanted = Math.floor(Number(qty) || 0);
  if (wanted < moq) return moq;
  if (Number.isFinite(stock) && wanted > stock) return stock;
  return wanted;
}

export default function Catalogue() {
  const { isApprovedBuyer, isLoggedIn, user } = useAuth();
  const { addToCart, items } = useCart();
  const [searchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState(
    searchParams.get("category") || "all"
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addedId, setAddedId] = useState(null);
  // Chosen packs per product, keyed by product id. Absent means "not
  // picked yet": the picker then starts at the MOQ (or the quantity
  // already in the cart, if that is higher).
  const [qtyById, setQtyById] = useState({});
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [allSuppliers, setAllSuppliers] = useState([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = {};
    if (category !== "all") params.category = category;
    if (supplierFilter !== "all") params.supplier = supplierFilter;
    api
      .get("/products", { params })
      .then((res) => {
        if (!cancelled)
          setProducts(Array.isArray(res.data) ? res.data : []);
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
  }, [category, supplierFilter]);

  // Supplier chips come from the full catalogue once, so they stay
  // visible while filtering (same lesson as category chips).
  useEffect(() => {
    api
      .get("/products")
      .then((res) => {
        const seen = new Map();
        (Array.isArray(res.data) ? res.data : []).forEach((p) => {
          if (p.supplier && p.supplier._id) {
            seen.set(
              p.supplier._id,
              p.supplier.businessName || p.supplier.name || "Supplier"
            );
          }
        });
        setAllSuppliers([...seen.entries()].map(([id, name]) => ({ id, name })));
      })
      .catch(() => {});
  }, []);

  // Always offer every category. Deriving the chips from the loaded
  // products made the other chips vanish as soon as one category was
  // picked, so the filter looked broken and switching category meant
  // going back through All first.
  const availableCategories = useCategories();

  function cartQty(productId) {
    const line = items.find((l) => l.product._id === productId);
    return line ? line.qtyPacks : 0;
  }

  // The quantity the picker shows for a product: an explicit choice if
  // the buyer made one, otherwise the MOQ — or the quantity already in
  // the cart when that is higher, so re-adding never silently resets it.
  function chosenQty(product) {
    const picked = qtyById[product._id];
    if (picked !== undefined) return clampPickerQty(product, picked);
    return Math.max(Number(product.moq) || 0, cartQty(product._id));
  }

  function setPickedQty(product, qty) {
    const next = clampPickerQty(product, qty);
    setQtyById((prev) => ({ ...prev, [product._id]: next }));
  }

  function handleAdd(product) {
    addToCart(product, chosenQty(product));
    setAddedId(product._id);
    setTimeout(() => setAddedId(null), 1500);
  }

  return (
    <div>
      <h1 className="page-title">
        <ShoppingBag size={26} /> Catalogue
      </h1>
      {!isLoggedIn && (
        <p className="notice">
          <Lock size={18} /> Log in with an approved business account to see prices &amp; order.
        </p>
      )}
      {isLoggedIn && user && user.status === "pending" && (
        <p className="notice">
          <Lock size={18} /> Approval pending — prices unlock soon.
        </p>
      )}
      {isLoggedIn && user && user.status === "rejected" && (
        <p className="error">
          <TriangleAlert size={18} /> Account not approved — contact the supplier.
        </p>
      )}

      <div className="chip-row" role="group" aria-label="Filter by category">
        <button
          type="button"
          className={`chip ${category === "all" ? "chip-active" : ""}`}
          onClick={() => setCategory("all")}
        >
          <LayoutGrid size={15} /> All
        </button>
        {availableCategories.map((c) => {
          const Icon = categoryIcon(c);
          return (
            <button
              key={c}
              type="button"
              className={`chip ${category === c ? "chip-active" : ""}`}
              onClick={() => setCategory(c)}
            >
              <Icon size={15} /> {categoryLabel(c)}
            </button>
          );
        })}
      </div>

      {/* Picks are unfiltered: showing them above a filtered grid
          made the filter look like it did nothing. */}
      {allSuppliers.length > 1 && (
        <div className="chip-row" role="group" aria-label="Filter by supplier">
          <button
            type="button"
            className={`chip ${supplierFilter === "all" ? "chip-active" : ""}`}
            onClick={() => setSupplierFilter("all")}
          >
            All suppliers
          </button>
          {allSuppliers.map((s) => (
            <button
              type="button"
              key={s.id}
              className={`chip ${supplierFilter === s.id ? "chip-active" : ""}`}
              onClick={() => setSupplierFilter(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {category === "all" && supplierFilter === "all" && <Recommendations />}

      {loading && (
        <div className="product-grid" aria-label="Loading catalogue">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {!loading && !error && products.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">
            <PackageSearch size={30} />
          </span>
          <h3>Nothing here yet</h3>
          <p>Try another category.</p>
        </div>
      )}

      <div className="product-grid">
        {products.map((product, index) => {
          const inCart = cartQty(product._id);
          const canOrder = isApprovedBuyer;
          const lowStock = product.stock <= 10;
          const CategoryIcon = categoryIcon(product.category);
          const qty = chosenQty(product);
          const outOfStock = product.stock < product.moq;
          return (
            <article
              className="product-card"
              key={product._id}
              style={{ animationDelay: `${Math.min(index, 5) * 0.06}s` }}
            >
              <ProductImage product={product} />
              <div className="product-body">
                <p className="product-category">
                  <CategoryIcon size={14} /> {categoryLabel(product.category)}
                </p>
                <h3>{product.name}</h3>
                {product.supplier && (
                  <p className="product-category">
                    by {product.supplier.businessName || product.supplier.name}
                  </p>
                )}
                <ul className="product-facts">
                  <li>
                    <Package size={14} /> Pack of {product.packSize}
                  </li>
                  <li>
                    <Hash size={14} /> MOQ {product.moq}
                  </li>
                  <li className={lowStock ? "stock-low" : "stock-ok"}>
                    {lowStock ? (
                      <TriangleAlert size={14} />
                    ) : (
                      <CircleCheck size={14} />
                    )}{" "}
                    {product.stock} in stock
                  </li>
                </ul>
                {product.pricePerPack !== undefined ? (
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
                ) : (
                  <p className="product-price-hidden">
                    <Lock size={15} /> Login to see price
                  </p>
                )}
                {canOrder ? (
                  <>
                    {!outOfStock && (
                      <div className="qty-picker">
                        <span className="qty-label">Packs</span>
                        <button
                          className="qty-btn"
                          type="button"
                          aria-label="One pack fewer"
                          disabled={qty <= product.moq}
                          onClick={() => setPickedQty(product, qty - 1)}
                        >
                          <Minus size={16} />
                        </button>
                        <input
                          className="qty-input"
                          type="number"
                          aria-label="Packs to add"
                          min={product.moq}
                          max={product.stock}
                          value={qty}
                          onChange={(e) =>
                            setPickedQty(product, Number(e.target.value))
                          }
                        />
                        <button
                          className="qty-btn"
                          type="button"
                          aria-label="One pack more"
                          disabled={qty >= product.stock}
                          onClick={() => setPickedQty(product, qty + 1)}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    )}
                    <button
                      className="button"
                      type="button"
                      disabled={outOfStock}
                      onClick={() => handleAdd(product)}
                    >
                      {outOfStock ? (
                        "Out of stock"
                      ) : addedId === product._id ? (
                        <>
                          <Check size={18} /> Added!
                        </>
                      ) : (
                        <>
                          <ShoppingCart size={18} /> Add {qty} packs
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <p className="muted">
                    <Lock size={14} /> Approved account needed to order.
                  </p>
                )}
                {inCart > 0 && (
                  <p className="muted">
                    <ShoppingCart size={14} /> In cart: {inCart} packs
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
