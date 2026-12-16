// Shared helpers: money formatting, bulk-discount tiers and category
// labels. The discount tiers mirror server/src/utils/bulkDiscount.js
// exactly, so the Bulk Savings Calculator shows the same discount the
// server applies at checkout:
//   total packs >= 100 -> 10% off the subtotal
//   total packs >= 50  ->  5% off the subtotal
//   fewer than 50      ->  no discount

import {
  BookOpen,
  FileText,
  Folder,
  Notebook,
  NotebookPen,
  Package,
  Palette,
  PenTool,
} from "lucide-react";

export function formatMoney(value) {
  const n = Number(value) || 0;
  const formatted = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Always show the currency: a bare number reads as a quantity,
  // not a price (catalogue cards showed "960.00 / pack").
  return n < 0 ? `-Rs ${formatted}` : `Rs ${formatted}`;
}

export function discountRate(totalPacks) {
  if (totalPacks >= 100) return 0.1;
  if (totalPacks >= 50) return 0.05;
  return 0;
}

export function calculateBulkDiscount(subtotal, totalPacks) {
  const rate = discountRate(totalPacks);
  const discount = Math.round(subtotal * rate * 100) / 100;
  return { rate, discount };
}

export const CATEGORIES = [
  "schoolbooks",
  "exercise-books",
  "notebooks",
  "writing-materials",
  "paper",
  "filing",
  "art-materials",
];

export function categoryLabel(slug) {
  return String(slug || "")
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Visual identity per category: a real photo (Unsplash, verified live),
// a Lucide icon and a solid accent colour. Used by product cards,
// category cards and the image fallback, so a product always looks
// good — photo first, icon on a solid tint if the photo ever fails
// to load.
const UNSPLASH = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=80`;

export const CATEGORY_META = {
  schoolbooks: {
    icon: BookOpen,
    color: "#1d4ed8",
    image: UNSPLASH("photo-1497633762265-9d179a990aa6"),
  },
  "exercise-books": {
    icon: NotebookPen,
    color: "#0d9488",
    image: UNSPLASH("photo-1517842645767-c639042777db"),
  },
  notebooks: {
    icon: Notebook,
    color: "#6d28d9",
    image: UNSPLASH("photo-1476275466078-4007374efbbe"),
  },
  "writing-materials": {
    icon: PenTool,
    color: "#b45309",
    image: UNSPLASH("photo-1585336261022-680e295ce3fe"),
  },
  paper: {
    icon: FileText,
    color: "#0284c7",
    image: UNSPLASH("photo-1586075010923-2dd4570fb338"),
  },
  filing: {
    icon: Folder,
    color: "#15803d",
    image: UNSPLASH("photo-1454165804606-c3d57bc86b40"),
  },
  "art-materials": {
    icon: Palette,
    color: "#be185d",
    image: UNSPLASH("photo-1513364776144-60967b0f800f"),
  },
};

export function categoryIcon(slug) {
  return (CATEGORY_META[slug] || {}).icon || Package;
}

export function categoryColor(slug) {
  return (CATEGORY_META[slug] || {}).color || "#0b1e4b";
}

export function categoryImage(slug) {
  return (CATEGORY_META[slug] || {}).image || "";
}

// A product's own photo wins; otherwise its category photo.
export function productImage(product) {
  if (product && product.imageUrl) return product.imageUrl;
  if (product && product.category) return categoryImage(product.category);
  return "";
}
