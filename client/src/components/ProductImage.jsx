// ProductImage — a product photo with a built-in fallback.
//
// Shows product.imageUrl, else the category photo. If the image fails
// to load (offline, blocked host), it swaps to a colourful gradient
// with the category emoji, so the card still looks finished.
import { useState } from "react";
import {
  categoryEmoji,
  categoryGradient,
  productImage,
} from "../utils/money";

export default function ProductImage({ product, className = "" }) {
  const [failed, setFailed] = useState(false);
  const src = productImage(product);
  const emoji = categoryEmoji(product?.category);
  const gradient = categoryGradient(product?.category);

  if (!src || failed) {
    return (
      <div className={`product-image-fallback ${gradient} ${className}`} aria-hidden="true">
        <span>{emoji}</span>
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
