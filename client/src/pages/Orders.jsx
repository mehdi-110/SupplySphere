// Orders page: the buyer's own orders from GET /api/orders/mine, an
// order detail with the Live Order Tracking Timeline, and the
// repeat-order flow. Repeating copies a past order and re-prices it at
// current prices; the buyer can change quantities first — for example
// more exercise-book packs — and the server re-checks stock and MOQ.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CircleCheck,
  CreditCard,
  LoaderCircle,
  Package,
  PackageSearch,
  RotateCcw,
  ShoppingBag,
} from "lucide-react";
import api, { apiErrorMessage } from "../api/client";
import OrderTimeline from "../components/OrderTimeline";
import PayForOrder from "../components/PayForOrder";
import { paymentMethodLabel } from "../components/PaymentMethodPicker";
import { formatMoney } from "../utils/money";
import { formatDateTime } from "../utils/datetime";

function orderTitle(order) {
  return `Order ${String(order._id).slice(-6).toUpperCase()}`;
}

function productName(item) {
  if (item.product && typeof item.product === "object") {
    return item.product.name;
  }
  return "Product";
}

function productId(item) {
  if (!item) return "";
  if (item.product && typeof item.product === "object") {
    return item.product._id;
  }
  return item.product;
}

export default function Orders() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const paymentResult = searchParams.get("payment");
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [repeatQty, setRepeatQty] = useState({});
  const [repeatError, setRepeatError] = useState("");
  const [repeatBusy, setRepeatBusy] = useState(false);
  const [repeatedId, setRepeatedId] = useState(null);

  const loadOrders = useCallback(() => {
    setLoading(true);
    api
      .get("/orders/mine")
      .then((res) => setOrders(Array.isArray(res.data) ? res.data : []))
      .catch((err) =>
        setError(apiErrorMessage(err, "Failed to load orders"))
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // When the URL carries an order id, load that order's detail.
  useEffect(() => {
    if (!id) {
      setSelected(null);
      return;
    }
    setError("");
    api
      .get(`/orders/${id}`)
      .then((res) => {
        setSelected(res.data);
        const initial = {};
        const items = Array.isArray(res.data && res.data.items)
          ? res.data.items
          : [];
        items.forEach((item) => {
          initial[productId(item)] = item.qtyPacks;
        });
        setRepeatQty(initial);
        setRepeatedId(null);
      })
      .catch((err) => setError(apiErrorMessage(err, "Failed to load order")));
  }, [id]);

  async function handleRepeat() {
    if (!selected) return;
    setRepeatError("");
    setRepeatBusy(true);
    try {
      const res = await api.post(`/orders/${selected._id}/repeat`, {
        items: (Array.isArray(selected.items) ? selected.items : []).map((item) => ({
          product: productId(item),
          qtyPacks: Number(repeatQty[productId(item)] ?? item.qtyPacks),
        })),
      });
      setRepeatedId(res.data._id);
      loadOrders();
    } catch (err) {
      setRepeatError(apiErrorMessage(err, "Could not repeat this order"));
    } finally {
      setRepeatBusy(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">
        <Package size={26} /> My orders
      </h1>
      {loading && (
        <p className="loading-line">
          <LoaderCircle size={18} className="spin" /> Loading orders...
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {paymentResult === "success" && (
        <p className="notice">
          <CircleCheck size={18} /> Payment received. Thank you.
        </p>
      )}
      {paymentResult === "failed" && (
        <p className="error">
          The payment did not go through. You can try again below.
        </p>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">
            <PackageSearch size={30} />
          </span>
          <h3>No orders yet</h3>
          <p>Your orders will show up here.</p>
          <Link className="button" to="/catalogue">
            <ShoppingBag size={18} /> Browse the catalogue
          </Link>
        </div>
      )}

      <div className="orders-layout">
        <ul className="order-list">
          {orders.map((order) => (
            <li key={order._id}>
              <Link
                to={`/orders/${order._id}`}
                className={selected && selected._id === order._id ? "active" : ""}
              >
                <strong>
                  <Package size={16} /> {orderTitle(order)}
                </strong>
                <span>
                  <span className={`status-badge status-${order.status}`}>
                    {order.status}
                  </span>{" "}
                  {formatMoney(order.total)}
                </span>
                <span className="muted">
                  Placed: {formatDateTime(order.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {selected && (
          <article className="order-detail">
            <h2>
              <Package size={22} /> {orderTitle(selected)}
            </h2>
            <p>
              <span className={`status-badge status-${selected.status}`}>
                {selected.status}
              </span>{" "}
              <CreditCard size={16} /> <strong>{selected.paymentStatus}</strong>
              {selected.paymentMethod && (
                <> ({paymentMethodLabel(selected.paymentMethod)})</>
              )}
            </p>
            <p className="muted">Placed: {formatDateTime(selected.createdAt)}</p>
            <OrderTimeline status={selected.status} />

            {selected.paymentStatus !== "paid" &&
              selected.status !== "cancelled" && (
                <PayForOrder
                  order={selected}
                  onPaid={() => {
                    loadOrders();
                    api
                      .get(`/orders/${selected._id}`)
                      .then((res) => setSelected(res.data))
                      .catch(() => {});
                  }}
                />
              )}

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
                {(selected.items || []).map((item, index) => (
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

            <h3>
              <RotateCcw size={19} /> Repeat this order
            </h3>
            <p className="muted">Same order, current prices. Adjust quantities first.</p>
            {selected.items && selected.items.map((item) => (
              <label key={productId(item)} className="repeat-line">
                {productName(item)}
                <input
                  type="number"
                  min={1}
                  value={repeatQty[productId(item)] ?? item.qtyPacks}
                  onChange={(e) =>
                    setRepeatQty((prev) => ({
                      ...prev,
                      [productId(item)]: Number(e.target.value),
                    }))
                  }
                />
              </label>
            ))}
            {repeatError && <p className="error">{repeatError}</p>}
            <button
              className="button"
              type="button"
              disabled={repeatBusy || selected.status === "cancelled"}
              onClick={handleRepeat}
            >
              {repeatBusy ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Repeating...
                </>
              ) : (
                <>
                  <RotateCcw size={18} /> Repeat this order
                </>
              )}
            </button>
            {repeatedId && (
              <p className="notice">
                <CircleCheck size={18} /> New order created.{" "}
                <Link to={`/orders/${repeatedId}`}>
                  View it <ArrowRight size={15} />
                </Link>
              </p>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
