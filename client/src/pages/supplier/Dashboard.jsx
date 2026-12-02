// Supplier dashboard home: counts, low-stock alerts and recent orders.
// Data comes from GET /api/admin/dashboard (supplier only).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../../api/client";
import { formatMoney } from "../../utils/money";

export default function SupplierDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/admin/dashboard")
      .then((res) => setData(res.data))
      .catch((err) => setError(apiErrorMessage(err, "Failed to load dashboard")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Loading dashboard...</p>;
  if (error) return <p className="error">{error}</p>;
  if (!data) return null;

  return (
    <div>
      <h1>Supplier dashboard</h1>
      <p className="muted">
        An overview of buyers, orders and stock. Start with pending buyers
        and pending orders.
      </p>

      <div className="stat-grid">
        <div className="stat-card">
          <strong>{data.pendingBuyers}</strong>
          <span>Buyers waiting for approval</span>
          <Link to="/supplier/buyers">Review buyers</Link>
        </div>
        <div className="stat-card">
          <strong>{data.totalBuyers}</strong>
          <span>Total business buyers</span>
        </div>
        <div className="stat-card">
          <strong>{data.pendingOrders}</strong>
          <span>Orders waiting to be confirmed</span>
          <Link to="/supplier/orders">Process orders</Link>
        </div>
        <div className="stat-card">
          <strong>{data.totalOrders}</strong>
          <span>Total orders</span>
        </div>
        <div className="stat-card">
          <strong>{formatMoney(data.totalSales)}</strong>
          <span>Total sales (non-cancelled orders)</span>
          <Link to="/supplier/analytics">View analytics</Link>
        </div>
      </div>

      <h2>Low stock — 10 packs or fewer</h2>
      {data.lowStock.length === 0 ? (
        <p>No product is low on stock.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Stock (packs)</th>
              <th>MOQ</th>
            </tr>
          </thead>
          <tbody>
            {data.lowStock.map((product) => (
              <tr key={product._id}>
                <td>{product.name}</td>
                <td>{product.category}</td>
                <td>{product.stock}</td>
                <td>{product.moq}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>
        <Link className="button" to="/supplier/products">
          Update stock and prices
        </Link>{" "}
        <Link className="button button-secondary" to="/supplier/scan">
          Scan a product
        </Link>
      </p>

      <h2>Recent orders</h2>
      {data.recentOrders.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        <ul className="order-list">
          {data.recentOrders.map((order) => (
            <li key={order._id}>
              <Link to={`/supplier/orders/${order._id}`}>
                <strong>
                  Order {String(order._id).slice(-6).toUpperCase()}
                </strong>
                <span>
                  {order.status} - {formatMoney(order.total)}
                </span>
                <span className="muted">
                  {order.buyer
                    ? order.buyer.businessName || order.buyer.name
                    : "Unknown buyer"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
