// Supplier product admin: list products, edit stock and price inline,
// add a new product, and hide a product from the catalogue.
// Uses the existing product routes: GET /api/products, POST /api/products,
// PUT /api/products/:id and DELETE /api/products/:id (which hides it).
import { useCallback, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../api/client";
import { CATEGORIES, categoryLabel, formatMoney } from "../../utils/money";

const EMPTY_FORM = {
  name: "",
  category: "schoolbooks",
  description: "",
  packSize: 12,
  pricePerPack: 0,
  stock: 0,
  moq: 1,
};

export default function ProductsAdmin() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [edits, setEdits] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadProducts = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .get("/products")
      .then((res) => {
        setProducts(res.data);
        const initial = {};
        res.data.forEach((product) => {
          initial[product._id] = {
            stock: product.stock,
            pricePerPack: product.pricePerPack,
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

  async function handleAdd(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await api.post("/products", {
        ...form,
        packSize: Number(form.packSize),
        pricePerPack: Number(form.pricePerPack),
        stock: Number(form.stock),
        moq: Number(form.moq),
      });
      setNotice(`${res.data.name} has been added to the catalogue.`);
      setForm(EMPTY_FORM);
      loadProducts();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not add this product"));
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
      <h1>Products and stock</h1>
      <p className="muted">
        Edit stock and price per pack in the table, or add a new product
        below. Hiding a product removes it from the catalogue without
        deleting it.
      </p>

      {loading && <p>Loading products...</p>}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {!loading && products.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Pack size</th>
              <th>Stock (packs)</th>
              <th>Price per pack</th>
              <th>MOQ</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product._id}>
                <td>
                  <strong>{product.name}</strong>
                  <br />
                  <span className="muted">
                    {categoryLabel(product.category)}
                  </span>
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
                    onClick={() => handleHide(product)}
                  >
                    Hide
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!loading && products.length === 0 && <p>No products yet.</p>}

      <h2>Add a new product</h2>
      <form className="form-page" onSubmit={handleAdd}>
        <label>
          Name
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          Category
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Description
          <input
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
          />
        </label>
        <label>
          Pack size (units per pack)
          <input
            type="number"
            min="1"
            required
            value={form.packSize}
            onChange={(e) => setForm({ ...form, packSize: e.target.value })}
          />
        </label>
        <label>
          Price per pack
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
          Stock (packs)
          <input
            type="number"
            min="0"
            required
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
          />
        </label>
        <label>
          Minimum order quantity (packs)
          <input
            type="number"
            min="1"
            required
            value={form.moq}
            onChange={(e) => setForm({ ...form, moq: e.target.value })}
          />
        </label>
        <p className="muted">
          Example: price {formatMoney(100)} per pack, stock 50 packs, MOQ 5
          packs.
        </p>
        <button className="button" type="submit">
          Add product
        </button>
      </form>
    </div>
  );
}
