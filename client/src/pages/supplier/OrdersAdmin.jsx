// Supplier order processing: all orders, filter by status, order
// detail, and status changes (confirm, pack, ship, deliver, cancel).
// Uses GET /api/orders (supplier), GET /api/orders/:id and
// PATCH /api/orders/:id/status. Confirming an order decrements stock;
// cancelling a confirmed order gives the stock back (server-side).
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { apiErrorMessage } from "../../api/client";
import OrderTimeline from "../../components/OrderTimeline";
import { formatMoney } from "../../utils/money";
import { formatDateTime } from "../../utils/datetime";

const STATUSES = ["", "pending", "confirmed", "packed", "shipped", "delivered", "cancelled"];
const NEXT_STATUS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

function orderTitle(order) {
  return `Order ${String(order._id).slice(-6).toUpperCase()}`;
}

function productName(item) {
  return item.product && typeof item.product === "object"
    ? item.product.name
    : "Product";
}

export default function OrdersAdmin() {
  const { id } = useParams();
  const [statusFilter, setStatusFilter] = useState("");
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const loadOrders = useCallback(() => {
    setLoading(true);
    setError("");
    const query = statusFilter ? `?status=${statusFilter}` : "";
    api
      .get(`/orders${query}`)
      .then((res) => setOrders(Array.isArray(res.data) ? res.data : []))
      .catch((err) => setError(apiErrorMessage(err, "Failed to load orders")))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!id) {
      setSelected(null);
      return;
    }
    api
      .get(`/orders/${id}`)
      .then((res) => setSelected(res.data))
      .catch((err) => setError(apiErrorMessage(err, "Failed to load order")));
  }, [id]);

  async function handleStatus(nextStatus) {
    if (!selected) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await api.patch(`/orders/${selected._id}/status`, {
        status: nextStatus,
      });
      setSelected(res.data);
      setNotice(`Order moved to ${nextStatus}.`);
      loadOrders();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update this order"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1>Orders</h1>
      <p className="muted">
        Process orders in order: confirm, pack, ship, then deliver.
        Confirming reserves the stock; cancelling a confirmed order
        returns it.
      </p>

      <div className="filter-row">
        <label>
          Status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value === "" ? "All orders" : value}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && <p>Loading orders...</p>}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="orders-layout">
        <ul className="order-list">
          {orders.map((order) => (
            <li key={order._id}>
              <Link
                to={`/supplier/orders/${order._id}`}
                className={selected && selected._id === order._id ? "active" : ""}
              >
                <strong>{orderTitle(order)}</strong>
                <span>
                  {order.status} - {formatMoney(order.total)}
                </span>
                <span className="muted">
                  {order.buyer
                    ? order.buyer.businessName || order.buyer.name
                    : "Unknown buyer"}
                </span>
                <span className="muted">Placed: {formatDateTime(order.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>

        {selected && (
          <article className="order-detail">
            <h2>{orderTitle(selected)}</h2>
            <p>
              Buyer:{" "}
              <strong>
                {selected.buyer
                  ? selected.buyer.businessName || selected.buyer.name
                  : "Unknown buyer"}
              </strong>
            </p>
            <p className="muted">Placed: {formatDateTime(selected.createdAt)}</p>
            <p>
              Status: <strong>{selected.status}</strong> - payment:{" "}
              <strong>{selected.paymentStatus}</strong>
            </p>
            <OrderTimeline status={selected.status} />
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Packs</th>
                  <th>Price per pack</th>
                  <th>Line total</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((item, index) => (
                  <tr key={index}>
                    <td>{productName(item)}</td>
                    <td>{item.qtyPacks}</td>
                    <td>{formatMoney(item.pricePerPack)}</td>
                    <td>{formatMoney(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>Subtotal: {formatMoney(selected.subtotal)}</p>
            <p>Bulk discount: -{formatMoney(selected.bulkDiscount)}</p>
            <p>
              <strong>Total: {formatMoney(selected.total)}</strong>
            </p>
            {selected.shippingAddress && (
              <p>Ship to: {selected.shippingAddress}</p>
            )}
            <h3>Change status</h3>
            {(NEXT_STATUS[selected.status] || []).length === 0 ? (
              <p>This order cannot change status any more.</p>
            ) : (
              (NEXT_STATUS[selected.status] || []).map((nextStatus) => (
                <button
                  key={nextStatus}
                  className="button"
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatus(nextStatus)}
                >
                  Mark {nextStatus}
                </button>
              ))
            )}
            <p>
              <Link to="/supplier/invoices">Issue an invoice for this order</Link>
            </p>
          </article>
        )}
      </div>
    </div>
  );
}
