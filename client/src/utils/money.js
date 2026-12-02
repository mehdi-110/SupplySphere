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
