// Shared helpers: money formatting, bulk-discount tiers and category
// labels. The discount tiers mirror server/src/utils/bulkDiscount.js
// exactly, so the Bulk Savings Calculator shows the same discount the
// server applies at checkout:
//   total packs >= 100 -> 10% off the subtotal
//   total packs >= 50  ->  5% off the subtotal
//   fewer than 50      ->  no discount

export function formatMoney(value) {
  const n = Number(value) || 0;
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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
// an emoji and a gradient. Used by product cards, category cards and
// the image fallback, so a product always looks good — photo first,
// gradient + emoji if the photo ever fails to load.
const UNSPLASH = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=80`;

export const CATEGORY_META = {
  schoolbooks: {
    emoji: "📚",
    image: UNSPLASH("photo-1497633762265-9d179a990aa6"),
    gradient: "grad-blue",
  },
  "exercise-books": {
    emoji: "📓",
    image: UNSPLASH("photo-1517842645767-c639042777db"),
    gradient: "grad-teal",
  },
  notebooks: {
    emoji: "📒",
    image: UNSPLASH("photo-1476275466078-4007374efbbe"),
    gradient: "grad-violet",
  },
  "writing-materials": {
    emoji: "✏️",
    image: UNSPLASH("photo-1585336261022-680e295ce3fe"),
    gradient: "grad-amber",
  },
  paper: {
    emoji: "📄",
    image: UNSPLASH("photo-1586075010923-2dd4570fb338"),
    gradient: "grad-sky",
  },
  filing: {
    emoji: "🗂️",
    image: UNSPLASH("photo-1454165804606-c3d57bc86b40"),
    gradient: "grad-green",
  },
  "art-materials": {
    emoji: "🎨",
    image: UNSPLASH("photo-1513364776144-60967b0f800f"),
    gradient: "grad-pink",
  },
};

export function categoryEmoji(slug) {
  return (CATEGORY_META[slug] || {}).emoji || "📦";
}

export function categoryImage(slug) {
  return (CATEGORY_META[slug] || {}).image || "";
}

export function categoryGradient(slug) {
  return (CATEGORY_META[slug] || {}).gradient || "grad-blue";
}

// A product's own photo wins; otherwise its category photo.
export function productImage(product) {
  if (product && product.imageUrl) return product.imageUrl;
  if (product && product.category) return categoryImage(product.category);
  return "";
}
