// Shopping cart, shared between the catalogue and checkout. Items are
// stored in localStorage so a cart survives a page refresh. Quantities
// are counted in packs and always respect the product's MOQ and stock:
// a line can never go below its MOQ or above available stock.
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { calculateBulkDiscount } from "../utils/money";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);
// Cart is scoped per user: each account has its own stored cart,
// guests have a separate one. The old shared key is removed so one
// user never sees another user's items.
const LEGACY_CART_KEY = "supplysphere_cart";
function cartKey(user) {
  return `supplysphere_cart_${user ? user._id : "guest"}`;
}

function clampQty(product, qty) {
  if (!product || typeof product !== "object") return Math.floor(Number(qty) || 0);
  const moq = Number(product.moq) || 0;
  const stock = Number(product.stock);
  const wanted = Math.floor(Number(qty) || 0);
  if (wanted < moq) return moq;
  if (Number.isFinite(stock) && wanted > stock) return stock;
  return wanted;
}

// A stored cart can be stale or hand-edited: only keep lines that are
// an object with a product object (with an _id) and a numeric quantity.
// One bad line must never throw during render and blank the page.
function isValidLine(line) {
  return (
    line &&
    typeof line === "object" &&
    line.product &&
    typeof line.product === "object" &&
    line.product._id &&
    Number.isFinite(Number(line.qtyPacks))
  );
}

function sanitizeCart(parsed) {
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(isValidLine)
    .map((line) => ({
      product: line.product,
      qtyPacks: Math.floor(Number(line.qtyPacks)),
    }));
}

function readStoredCart(key) {
  try {
    localStorage.removeItem(LEGACY_CART_KEY);
    const raw = localStorage.getItem(key);
    return raw ? sanitizeCart(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function writeStoredCart(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Storage can be full or blocked (private mode, WebView): the
    // cart still works in memory, it just does not persist.
  }
}

export function CartProvider({ children }) {
  const { user } = useAuth();
  const key = cartKey(user);
  const canUseCart = !user || user.role === "buyer";
  const [items, setItems] = useState(() => readStoredCart(key));
  const [loadedKey, setLoadedKey] = useState(key);

  // Login/logout/account switch: load only that user's cart.
  useEffect(() => {
    if (key !== loadedKey) {
      setItems(readStoredCart(key));
      setLoadedKey(key);
    }
  }, [key, loadedKey]);

  useEffect(() => {
    if (key === loadedKey) writeStoredCart(key, items);
  }, [key, loadedKey, items]);

  function addToCart(product, qty) {
    if (!canUseCart) return;
    const wanted = qty === undefined ? product.moq : qty;
    setItems((prev) => {
      const existing = prev.find((line) => line.product._id === product._id);
      if (existing) {
        const nextQty = clampQty(product, existing.qtyPacks + wanted);
        return prev.map((line) =>
          line.product._id === product._id
            ? { ...line, qtyPacks: nextQty }
            : line
        );
      }
      return [...prev, { product, qtyPacks: clampQty(product, wanted) }];
    });
  }

  function updateQty(productId, qty) {
    setItems((prev) =>
      prev.map((line) =>
        line.product._id === productId
          ? { ...line, qtyPacks: clampQty(line.product, qty) }
          : line
      )
    );
  }

  function removeFromCart(productId) {
    setItems((prev) => prev.filter((line) => line.product._id !== productId));
  }

  function clearCart() {
    setItems([]);
  }

  // AI chat agent returns the authoritative cart after acting
  // (add/remove/clear/checkout); apply it so UI + badge update.
  function replaceCart(lines) {
    if (!canUseCart || !Array.isArray(lines)) return;
    setItems(sanitizeCart(lines));
  }

  const totals = useMemo(() => {
    const totalPacks = items.reduce(
      (sum, line) => sum + (Number(line && line.qtyPacks) || 0),
      0
    );
    const subtotal = items.reduce(
      (sum, line) =>
        sum +
        (Number(line && line.qtyPacks) || 0) *
          (Number(line && line.product && line.product.pricePerPack) || 0),
      0
    );
    const { rate, discount } = calculateBulkDiscount(subtotal, totalPacks);
    return { totalPacks, subtotal, rate, discount, total: subtotal - discount };
  }, [items]);

  const value = {
    items: canUseCart ? items : [],
    totals,
    addToCart,
    updateQty,
    removeFromCart,
    clearCart,
    replaceCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return ctx;
}
