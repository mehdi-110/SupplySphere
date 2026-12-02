// Shopping cart, shared between the catalogue and checkout. Items are
// stored in localStorage so a cart survives a page refresh. Quantities
// are counted in packs and always respect the product's MOQ and stock:
// a line can never go below its MOQ or above available stock.
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { calculateBulkDiscount } from "../utils/money";

const CartContext = createContext(null);
const CART_KEY = "supplysphere_cart";

function clampQty(product, qty) {
  const wanted = Math.floor(Number(qty) || 0);
  if (wanted < product.moq) return product.moq;
  if (wanted > product.stock) return product.stock;
  return wanted;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  function addToCart(product, qty) {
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

  const totals = useMemo(() => {
    const totalPacks = items.reduce((sum, line) => sum + line.qtyPacks, 0);
    const subtotal = items.reduce(
      (sum, line) => sum + line.qtyPacks * (line.product.pricePerPack || 0),
      0
    );
    const { rate, discount } = calculateBulkDiscount(subtotal, totalPacks);
    return { totalPacks, subtotal, rate, discount, total: subtotal - discount };
  }, [items]);

  const value = {
    items,
    totals,
    addToCart,
    updateQty,
    removeFromCart,
    clearCart,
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
