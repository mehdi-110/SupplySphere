// Live category list: built-in seven plus any the supplier added
// from the panel (GET /api/categories). Falls back to the built-in
// list if the API is unreachable, so filters never break.
import { useEffect, useState } from "react";
import api from "../api/client";
import { CATEGORIES } from "./money";

let cached = null;

export function useCategories() {
  const [categories, setCategories] = useState(cached || CATEGORIES);
  useEffect(() => {
    let cancelled = false;
    api
      .get("/categories")
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          cached = res.data;
          if (!cancelled) setCategories(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return categories;
}

export function refreshCategoriesCache(slugs) {
  cached = slugs;
}
