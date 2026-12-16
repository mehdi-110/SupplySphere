// Supplier product admin: list products, edit stock and price inline,
// add a new product, and hide a product from the catalogue.
// Uses the existing product routes: GET /api/products, POST /api/products,
// PUT /api/products/:id and DELETE /api/products/:id (which hides it).
import { useCallback, useEffect, useState } from "react";
import { Image as ImageIcon, Lightbulb, LoaderCircle, Package } from "lucide-react";
import api, { apiErrorMessage } from "../../api/client";
import {
  categoryColor,
  categoryIcon,
  categoryLabel,
  formatMoney,
} from "../../utils/money";
import { useCategories } from "../../utils/categories";

const EMPTY_FORM = {
  name: "",
  category: "schoolbooks",
  description: "",
  imageUrl: "",
  packSize: 12,
  pricePerPack: 0,
  stock: 0,
  moq: 1,
};

function ProductThumb({ product }) {
  const [failed, setFailed] = useState(false);
  const src = product.imageUrl || "";
  if (!src || failed) {
    const Icon = categoryIcon(product.category);
    const color = categoryColor(product.category);
    return (
      <span
        className="table-thumb-fallback"
        style={{ backgroundColor: `${color}14`, color }}
      >
        <Icon size={24} />
      </span>
    );
  }
  return (
    <img
      className="table-thumb"
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export default function ProductsAdmin() {
  const categories = useCategories();
  const [newCategory, setNewCategory] = useState("");
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [edits, setEdits] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const loadProducts = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .get("/products", { params: { mine: 1 } })
      .then((res) => {
        setProducts(Array.isArray(res.data) ? res.data : []);
        const initial = {};
        res.data.forEach((product) => {
          initial[product._id] = {
            stock: product.stock,
            pricePerPack: product.pricePerPack,
            imageUrl: product.imageUrl || "",
          };
        });
        setEdits(initial);
      })
      .catch((err) =>
        setError(apiErrorMessage(err, "Failed to load products"))
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  function startEdit(product) {
    setEditingId(product._id);
    setForm({
      name: product.name,
      category: product.category,
      description: product.description || "",
      imageUrl: product.imageUrl || "",
      packSize: product.packSize,
      pricePerPack: product.pricePerPack,
      stock: product.stock,
      moq: product.moq,
    });
    setError("");
    setNotice(`Editing ${product.name} — change anything below and save.`);
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setNotice("");
  }

  async function handleAdd(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const payload = {
      ...form,
      packSize: Number(form.packSize),
      pricePerPack: Number(form.pricePerPack),
      stock: Number(form.stock),
      moq: Number(form.moq),
    };
    try {
      if (editingId) {
        const res = await api.put(`/products/${editingId}`, payload);
        setNotice(`${res.data.name} has been updated.`);
        setEditingId(null);
      } else {
        const res = await api.post("/products", payload);
        setNotice(`${res.data.name} has been added to the catalogue.`);
      }
      setForm(EMPTY_FORM);
      loadProducts();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not save this product"));
    }
  }

  async function handleAddCategory(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await api.post("/categories", { name: newCategory });
      setNotice(`Category "${res.data.name}" added. It now appears in the catalogue filter.`);
      setForm((prev) => ({ ...prev, category: res.data.slug }));
      setNewCategory("");
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not add this category"));
    }
  }

  async function handleSave(product) {
    setError("");
    setNotice("");
    setBusyId(product._id);
    try {
      const res = await api.put(`/products/${product._id}`, {
        stock: Number(edits[product._id].stock),
        pricePerPack: Number(edits[product._id].pricePerPack),
        imageUrl: (edits[product._id].imageUrl || "").trim(),
      });
      setNotice(`${res.data.name} has been updated.`);
      loadProducts();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update this product"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleHide(product) {
    setError("");
    setNotice("");
    try {
      await api.delete(`/products/${product._id}`);
      setNotice(`${product.name} has been hidden from the catalogue.`);
      loadProducts();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not hide this product"));
    }
  }

  return (
    <div>
      <h1 className="page-title">
        <Package size={26} /> Products &amp; stock
      </h1>

      {loading && (
        <p className="loading-line">
          <LoaderCircle size={18} className="spin" /> Loading products...
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {!loading && products.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Image URL</th>
              <th>Pack size</th>
              <th>Stock (packs)</th>
              <th>Price per pack</th>
              <th>MOQ</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const CategoryIcon = categoryIcon(product.category);
              return (
              <tr key={product._id}>
                <td>
                  <ProductThumb product={product} />
                  <strong>{product.name}</strong>
                  <br />
                  <span className="muted product-category">
                    <CategoryIcon size={13} />{" "}
                    {categoryLabel(product.category)}
                  </span>
                </td>
                <td>
                  <input
                    type="url"
                    placeholder="https://…"
                    aria-label={`Image URL for ${product.name}`}
                    value={edits[product._id]?.imageUrl ?? product.imageUrl ?? ""}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [product._id]: {
                          ...prev[product._id],
                          imageUrl: e.target.value,
                        },
                      }))
                    }
                  />
                </td>
                <td>{product.packSize}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    aria-label={`Stock for ${product.name}`}
                    value={edits[product._id]?.stock ?? product.stock}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [product._id]: {
                          ...prev[product._id],
                          stock: e.target.value,
                        },
                      }))
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label={`Price per pack for ${product.name}`}
                    value={
                      edits[product._id]?.pricePerPack ?? product.pricePerPack
                    }
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [product._id]: {
                          ...prev[product._id],
                          pricePerPack: e.target.value,
                        },
                      }))
                    }
                  />
                </td>
                <td>{product.moq}</td>
                <td>
                  <button
                    className="button"
                    type="button"
                    disabled={busyId === product._id}
                    onClick={() => handleSave(product)}
                  >
                    Save
                  </button>{" "}
                  <button
                    className="button button-link"
                    type="button"
                    onClick={() => startEdit(product)}
                  >
                    Edit
                  </button>{" "}
                  <button
                    className="button button-link"
                    type="button"
                    onClick={() => handleHide(product)}
                  >
                    Hide
                  </button>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!loading && products.length === 0 && <p>No products yet.</p>}

      <h2>Add a new category</h2>
      <form className="form-page" onSubmit={handleAddCategory}>
        <label>
          Category name <span className="req-star" aria-hidden="true">*</span>
          <input
            required
            placeholder="e.g. Geometry Tools"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
        </label>
        <button className="button" type="submit">
          Add category
        </button>
      </form>

      <h2>{editingId ? "Edit product" : "Add a new product"}</h2>
      <form className="form-page" onSubmit={handleAdd}>
        <label>
          Name <span className="req-star" aria-hidden="true">*</span>
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          Category <span className="req-star" aria-hidden="true">*</span>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Description <span className="optional-tag">(optional)</span>
          <input
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
          />
        </label>
        <label>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <ImageIcon size={16} /> Image URL <span className="optional-tag">(optional)</span>
          </span>
          <input
            type="url"
            placeholder="https://images.unsplash.com/… (blank = category photo)"
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
          />
        </label>
        {form.imageUrl && (
          <p>
            <img
              className="table-thumb"
              src={form.imageUrl}
              alt="Preview"
              onError={(e) => {
                e.target.style.display = "none";
              }}
            />
          </p>
        )}
        <label>
          Pack size (units per pack) <span className="req-star" aria-hidden="true">*</span>
          <input
            type="number"
            min="1"
            required
            value={form.packSize}
            onChange={(e) => setForm({ ...form, packSize: e.target.value })}
          />
        </label>
        <label>
          Price per pack <span className="req-star" aria-hidden="true">*</span>
          <input
            type="number"
            min="0"
            step="0.01"
            required
            value={form.pricePerPack}
            onChange={(e) =>
              setForm({ ...form, pricePerPack: e.target.value })
            }
          />
        </label>
        <label>
          Stock (packs) <span className="req-star" aria-hidden="true">*</span>
          <input
            type="number"
            min="0"
            required
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
          />
        </label>
        <label>
          Minimum order quantity (packs) <span className="req-star" aria-hidden="true">*</span>
          <input
            type="number"
            min="1"
            required
            value={form.moq}
            onChange={(e) => setForm({ ...form, moq: e.target.value })}
          />
        </label>
        <p className="muted">
          <Lightbulb size={15} /> Example: price {formatMoney(100)} / pack, stock 50, MOQ 5.
        </p>
        <button className="button" type="submit">
          {editingId ? "Save changes" : "Add product"}
        </button>
        {editingId && (
          <button className="button button-link" type="button" onClick={cancelEdit}>
            Cancel edit
          </button>
        )}
      </form>
    </div>
  );
}
