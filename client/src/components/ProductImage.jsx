// ProductImage — a product photo with a built-in fallback.
//
// Shows product.imageUrl, else the category photo. If the image fails
// to load (offline, blocked host), it swaps to a solid tint with the
// category icon, so the card still looks finished.
import { useState } from "react";
import {
  categoryColor,
  categoryIcon,
  productImage,
} from "../utils/money";

export default function ProductImage({ product, className = "" }) {
  const [failed, setFailed] = useState(false);
  const src = productImage(product);
  const Icon = categoryIcon(product?.category);
  const color = categoryColor(product?.category);

  if (!src || failed) {
    return (
      <div
        className={`product-image-fallback ${className}`}
        style={{ backgroundColor: `${color}14`, color }}
        aria-hidden="true"
      >
        <Icon size={52} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      className={`product-image ${className}`}
      src={src}
      alt={product?.name || "Product"}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
