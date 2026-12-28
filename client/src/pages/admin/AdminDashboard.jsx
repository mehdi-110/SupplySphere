// Admin panel (admin only): platform stats, supplier applications,
// buyer approvals, orders and products.
//
// Data comes from the admin API (admin only unless noted):
//   GET  /api/admin/stats — pending/total suppliers and buyers, total
//        orders, total revenue, total products.
//   GET  /api/admin/suppliers?status= — supplier applications, newest
//        first. POST /suppliers/:id/approve or /reject.
//   GET  /api/admin/buyers?status=pending — buyer accounts waiting for
//        approval. POST /buyers/:id/approve or /reject. (The supplier
//        uses the same endpoints from the supplier panel.)
//   GET  /api/admin/orders — all orders, newest first.
//   GET  /api/admin/products — all products, newest first.
//
// The three pending buyer accounts from 2026-12-06 are approved or
// rejected from here by the admin — never automatically.
import { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  CircleDollarSign,
  Clock,
  LayoutDashboard,
  LoaderCircle,
  Package,
  Receipt,
  ShieldCheck,
  Users,
} from "lucide-react";
import api, { apiErrorMessage } from "../../api/client";
import { formatMoney } from "../../utils/money";
import { formatDateTime } from "../../utils/datetime";

const STATUSES = ["pending", "approved", "rejected", "all"];

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [supplierStatus, setSupplierStatus] = useState("pending");
  const [suppliers, setSuppliers] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [buyerStatus, setBuyerStatus] = useState("pending");
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadSuppliers = useCallback(() => {
    api
      .get(`/admin/suppliers?status=${supplierStatus}`)
      .then((res) => setSuppliers(Array.isArray(res.data) ? res.data : []))
      .catch((err) =>
        setError(apiErrorMessage(err, "Failed to load suppliers"))
      );
  }, [supplierStatus]);

  const loadAll = useCallback(() => {
    setLoading(true);
    setError("");
    Promise.all([
      api.get("/admin/stats").then((res) => setStats(res.data)),
      api
        .get(`/admin/buyers?status=${buyerStatus}`)
        .then((res) => setBuyers(Array.isArray(res.data) ? res.data : [])),
      api
        .get("/admin/orders")
        .then((res) => setOrders(Array.isArray(res.data) ? res.data : [])),
      api
        .get("/admin/products")
        .then((res) =>
          setProducts(Array.isArray(res.data) ? res.data : [])
        ),
    ])
      .catch((err) => setError(apiErrorMessage(err, "Failed to load admin panel")))
      .finally(() => setLoading(false));
  }, [buyerStatus]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  async function handleDecision(kind, account, action) {
    setError("");
    setNotice("");
    setBusyId(`${kind}-${account._id}`);
    try {
      await api.post(`/admin/${kind}/${account._id}/${action}`);
      setNotice(
        `${account.businessName || account.name} has been ${
          action === "approve" ? "approved" : "rejected"
        }.`
      );
      if (kind === "suppliers") loadSuppliers();
      loadAll();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update this account"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(kind, account) {
    const label = account.businessName || account.name;
    if (!window.confirm(`Delete ${label} permanently? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    setBusyId(`${kind}-${account._id}`);
    try {
      await api.delete(`/admin/${kind}/${account._id}`);
      setNotice(`${label} has been deleted.`);
      if (kind === "suppliers") loadSuppliers();
      loadAll();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not delete this account"));
    } finally {
      setBusyId(null);
    }
  }

  if (loading)
    return (
      <p className="loading-line">
        <LoaderCircle size={18} className="spin" /> Loading admin panel...
      </p>
    );
  if (error && !stats) return <p className="error">{error}</p>;
  if (!stats) return null;

  const STATS = [
    {
      icon: Clock,
      color: "#b45309",
      value: stats.pendingSuppliers,
      label: "Suppliers waiting",
    },
    {
      icon: Briefcase,
      color: "#1d4ed8",
      value: stats.totalSuppliers,
      label: "Total suppliers",
    },
    {
      icon: Clock,
      color: "#b45309",
      value: stats.pendingBuyers,
      label: "Buyers waiting",
    },
    {
      icon: Users,
      color: "#6d28d9",
      value: stats.totalBuyers,
      label: "Total buyers",
    },
    {
      icon: Receipt,
      color: "#0d9488",
      value: stats.totalOrders,
      label: "Total orders",
    },
    {
      icon: CircleDollarSign,
      color: "#15803d",
      value: formatMoney(stats.totalRevenue),
      label: "Total revenue",
    },
    {
      icon: Package,
      color: "#1d4ed8",
      value: stats.totalProducts,
      label: "Total products",
    },
  ];

  return (
    <div>
      <h1 className="page-title">
        <ShieldCheck size={26} /> Admin panel
      </h1>
      <p className="muted">
        Approve new suppliers and buyers, and keep an eye on orders and
        products across the platform.
      </p>

      <div className="stat-grid">
        {STATS.map((stat) => (
          <div className="stat-card" key={stat.label}>
            <span
              className="stat-icon"
              style={{ backgroundColor: `${stat.color}14`, color: stat.color }}
            >
              <stat.icon size={22} />
            </span>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </div>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <h2 className="section-heading">
        <Briefcase size={22} /> Supplier applications
      </h2>
      <p className="muted">
        New suppliers wait here until you approve them. A pending supplier
        cannot use any supplier tool until approved.
      </p>
      <div className="filter-row">
        <label>
          Show
          <select
            value={supplierStatus}
            onChange={(e) => setSupplierStatus(e.target.value)}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value === "all" ? "All suppliers" : value}
              </option>
            ))}
          </select>
        </label>
      </div>
      {suppliers.length === 0 ? (
        <p>No suppliers with this status.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Contact</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((supplier) => (
              <tr key={supplier._id}>
                <td>
                  <strong>{supplier.businessName}</strong>
                  <br />
                  <span className="muted">{supplier.name}</span>
                </td>
                <td>
                  {supplier.email}
                  <br />
                  <span className="muted">{supplier.phone || "-"}</span>
                </td>
                <td>{supplier.status}</td>
                <td>
                  {supplier.status !== "approved" && (
                    <button
                      className="button"
                      type="button"
                      disabled={busyId === `suppliers-${supplier._id}`}
                      onClick={() =>
                        handleDecision("suppliers", supplier, "approve")
                      }
                    >
                      Approve
                    </button>
                  )}{" "}
                  {supplier.status !== "rejected" && (
                    <button
                      className="button button-secondary"
                      type="button"
                      disabled={busyId === `suppliers-${supplier._id}`}
                      onClick={() =>
                        handleDecision("suppliers", supplier, "reject")
                      }
                    >
                      Reject
                    </button>
                  )}{" "}
                  <button
                    className="button button-link"
                    type="button"
                    disabled={busyId === `suppliers-${supplier._id}`}
                    onClick={() => handleDelete("suppliers", supplier)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="section-heading">
        <Users size={22} /> Buyers
      </h2>
      <div className="chip-row" role="group" aria-label="Filter buyers by status">
        {STATUSES.map((value) => (
          <button
            key={value}
            type="button"
            className={`chip ${buyerStatus === value ? "chip-active" : ""}`}
            onClick={() => setBuyerStatus(value)}
          >
            {value === "all" ? "All buyers" : value}
          </button>
        ))}
      </div>
      {buyers.length === 0 ? (
        <p>No buyers with this status.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Contact</th>
              <th>Type</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {buyers.map((buyer) => (
              <tr key={buyer._id}>
                <td>
                  <strong>{buyer.businessName}</strong>
                  <br />
                  <span className="muted">{buyer.name}</span>
                </td>
                <td>
                  {buyer.email}
                  <br />
                  <span className="muted">{buyer.phone || "-"}</span>
                </td>
                <td>{buyer.businessType}</td>
                <td>
                  <button
                    className="button"
                    type="button"
                    disabled={busyId === `buyers-${buyer._id}`}
                    onClick={() => handleDecision("buyers", buyer, "approve")}
                  >
                    Approve
                  </button>{" "}
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={busyId === `buyers-${buyer._id}`}
                    onClick={() => handleDecision("buyers", buyer, "reject")}
                  >
                    Reject
                  </button>{" "}
                  <button
                    className="button button-link"
                    type="button"
                    disabled={busyId === `buyers-${buyer._id}`}
                    onClick={() => handleDelete("buyers", buyer)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="section-heading">
        <Receipt size={22} /> Recent orders
      </h2>
      {orders.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Buyer</th>
              <th>Status</th>
              <th>Placed</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.slice(0, 10).map((order) => (
              <tr key={order._id}>
                <td>{String(order._id).slice(-6).toUpperCase()}</td>
                <td>
                  {order.buyer
                    ? order.buyer.businessName || order.buyer.name
                    : "Unknown buyer"}
                </td>
                <td>{order.status}</td>
                <td>{formatDateTime(order.createdAt)}</td>
                <td>{formatMoney(order.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="section-heading">
        <Package size={22} /> Products
      </h2>
      {products.length === 0 ? (
        <p>No products yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Price / pack</th>
              <th>Stock</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product._id}>
                <td>{product.name}</td>
                <td>{product.category}</td>
                <td>{formatMoney(product.pricePerPack)}</td>
                <td>{product.stock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
