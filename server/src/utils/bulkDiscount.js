// Bulk discount helper — one rule, used by the checkout in
// routes/orders.js and by the Bulk Savings Calculator on the frontend.
//
// The discount is based on the total number of packs in the order:
//   total packs >= 100  -> 10% off the subtotal
//   total packs >= 50   ->  5% off the subtotal
//   fewer than 50 packs -> no discount
// The supplier can change these thresholds here in one place.
//
// calculateBulkDiscount(subtotal, totalPacks) returns
// { rate, discount } where discount is the amount to subtract, rounded
// to two decimals. totalPacks is the sum of qtyPacks across all lines.

const TIERS = [
  { minPacks: 100, rate: 0.1 },
  { minPacks: 50, rate: 0.05 },
];

function discountRate(totalPacks) {
  const tier = TIERS.find((t) => totalPacks >= t.minPacks);
  return tier ? tier.rate : 0;
}

function calculateBulkDiscount(subtotal, totalPacks) {
  const rate = discountRate(totalPacks);
  const discount = Math.round(subtotal * rate * 100) / 100;
  return { rate, discount };
}

module.exports = { calculateBulkDiscount, discountRate, TIERS };
