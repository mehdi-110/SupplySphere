// Supplier dashboard home: counts, low-stock alerts and recent orders.
// Data comes from GET /api/admin/dashboard (supplier only).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  TriangleAlert,
  ArrowRight,
  CircleCheck,
  CircleDollarSign,
  Clock,
  LayoutDashboard,
  LoaderCircle,
  Package,
  PackageSearch,
  Receipt,
  ScanLine,
  Users,
} from "lucide-react";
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

  if (loading)
    return (
      <p className="loading-line">
        <LoaderCircle size={18} className="spin" /> Loading dashboard...
      </p>
    );
  if (error) return <p className="error">{error}</p>;
  if (!data) return null;

  const STATS = [
    {
      icon: Clock,
      color: "#b45309",
      value: data.pendingBuyers,
      label: "Buyers waiting",
      link: { to: "/supplier/buyers", label: "Review" },
    },
    {
      icon: Users,
      color: "#6d28d9",
      value: data.totalBuyers,
      label: "Total buyers",
    },
    {
      icon: Package,
      color: "#1d4ed8",
      value: data.pendingOrders,
      label: "Orders waiting",
      link: { to: "/supplier/orders", label: "Process" },
    },
    {
      icon: Receipt,
      color: "#0d9488",
      value: data.totalOrders,
      label: "Total orders",
    },
    {
      icon: CircleDollarSign,
      color: "#15803d",
      value: formatMoney(data.totalSales),
      label: "Total sales",
      link: { to: "/supplier/analytics", label: "Analytics" },
    },
  ];

  return (
    <div>
      <h1 className="page-title">
        <LayoutDashboard size={26} /> Supplier dashboard
      </h1>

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
            {stat.link && (
              <Link to={stat.link.to}>
                {stat.link.label} <ArrowRight size={15} />
              </Link>
            )}
          </div>
        ))}
      </div>

      <h2 className="section-heading">
        <TriangleAlert size={22} /> Low stock — 10 packs or fewer
      </h2>
      {data.lowStock.length === 0 ? (
        <p>
          <CircleCheck size={17} /> All stocked up.
        </p>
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
          <Package size={18} /> Update stock &amp; prices
        </Link>{" "}
        <Link className="button button-secondary" to="/supplier/scan">
          <ScanLine size={18} /> Scan a product
        </Link>
      </p>

      <h2 className="section-heading">
        <Clock size={22} /> Recent orders
      </h2>
      {data.recentOrders.length === 0 ? (
        <p>
          <PackageSearch size={17} /> No orders yet.
        </p>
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
