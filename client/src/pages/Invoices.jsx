// Invoices page: the buyer's invoices from GET /api/invoices, with
// the payment status of each invoice. Selecting an invoice loads its
// detail from GET /api/invoices/:id. Payments recorded against the
// order are shown from GET /api/payments, so the buyer can see how
// much is paid and how much is still due. Only "recorded" and
// "verified" payments count as paid — a "pending" manual or PayFast
// payment is shown as pending until the supplier verifies it or
// PayFast confirms it.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard, LoaderCircle, Receipt } from "lucide-react";
import api, { apiErrorMessage } from "../api/client";
import { formatMoney } from "../utils/money";
import { formatDateTime } from "../utils/datetime";

const COUNTED_STATUSES = ["recorded", "verified"];

function orderIdOf(invoice) {
  if (!invoice || !invoice.order) {
    return null;
  }
  return typeof invoice.order === "object" ? invoice.order._id : invoice.order;
}

export default function Invoices() {
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.get("/invoices"), api.get("/payments")])
      .then(([invoicesRes, paymentsRes]) => {
        setInvoices(invoicesRes.data);
        setPayments(paymentsRes.data);
      })
      .catch((err) =>
        setError(apiErrorMessage(err, "Failed to load invoices"))
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function selectInvoice(invoice) {
    setError("");
    api
      .get(`/invoices/${invoice._id}`)
      .then((res) => setSelected(res.data))
      .catch((err) =>
        setError(apiErrorMessage(err, "Failed to load invoice"))
      );
  }

  function paymentsForInvoice(invoiceId) {
    return payments.filter(
      (p) =>
        p.invoice === invoiceId ||
        (p.invoice && typeof p.invoice === "object" && p.invoice._id === invoiceId)
    );
  }

  return (
    <div>
      <h1 className="page-title">
        <Receipt size={26} /> Invoices
      </h1>
      {loading && (
        <p className="loading-line">
          <LoaderCircle size={18} className="spin" /> Loading invoices...
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {!loading && !error && invoices.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">
            <Receipt size={30} />
          </span>
          <h3>No invoices yet</h3>
          <p>They appear once the supplier issues one.</p>
        </div>
      )}

      <table className="table">
        <thead>
          <tr>
            <th>Invoice</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Due</th>
            <th>Paid so far</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => {
            const paid = paymentsForInvoice(invoice._id)
              .filter((p) => COUNTED_STATUSES.includes(p.status))
              .reduce((sum, p) => sum + Number(p.amount || 0), 0);
            return (
              <tr
                key={invoice._id}
                onClick={() => selectInvoice(invoice)}
                className="clickable-row"
              >
                <td>{invoice.invoiceNumber}</td>
                <td>{formatMoney(invoice.amount)}</td>
                <td>{invoice.status}</td>
                <td>
                  {invoice.dueAt
                    ? new Date(invoice.dueAt).toLocaleDateString()
                    : "-"}
                </td>
                <td>{formatMoney(paid)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {selected && (
        <article className="invoice-paper" id="invoice-paper">
          <div className="invoice-head">
            <div className="invoice-brand">
              <img src="/logo.svg" alt="SupplySphere" className="invoice-logo" />
              <div>
                <strong>SupplySphere</strong>
                <span>Wholesale Stationery, Delivered</span>
                <span>Lahore, Pakistan · support@supplysphere.com</span>
                <span>Mon–Sat, 9:00 AM – 6:00 PM</span>
              </div>
            </div>
            <div className="invoice-meta">
              <h2>INVOICE</h2>
              <span>{selected.invoiceNumber}</span>
              <span>
                Issued:{" "}
                {selected.issuedAt
                  ? new Date(selected.issuedAt).toLocaleDateString()
                  : "-"}
              </span>
              {selected.order && selected.order.createdAt && (
                <span>Order placed: {formatDateTime(selected.order.createdAt)}</span>
              )}
              <span>
                Due:{" "}
                {selected.dueAt
                  ? new Date(selected.dueAt).toLocaleDateString()
                  : "-"}
              </span>
              <span className={`invoice-stamp ${selected.status === "paid" ? "is-paid" : ""}`}>
                {selected.status === "paid" ? "PAID" : "UNPAID"}
              </span>
            </div>
          </div>

          <div className="invoice-parties">
            <div>
              <h3>Billed to</h3>
              <strong>{selected.buyer?.businessName || selected.buyer?.name || "Buyer"}</strong>
              <span>{selected.buyer?.name}</span>
              <span>{selected.buyer?.email}</span>
              {selected.order?.shippingAddress && (
                <span>{selected.order.shippingAddress}</span>
              )}
            </div>
            <div>
              <h3>Order</h3>
              <span>
                Order ID:{" "}
                {orderIdOf(selected)
                  ? String(orderIdOf(selected)).slice(-6).toUpperCase()
                  : "-"}
              </span>
              <span>Status: {selected.order?.status || "-"}</span>
              <span>Payment: {selected.order?.paymentMethod || "-"}</span>
            </div>
          </div>

          {Array.isArray(selected.order?.items) && selected.order.items.length > 0 && (
            <table className="invoice-items">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Packs</th>
                  <th>Price per pack</th>
                  <th>Line total</th>
                </tr>
              </thead>
              <tbody>
                {selected.order.items.map((item, i) => (
                  <tr key={i}>
                    <td>{item.product?.name || item.name || "Product"}</td>
                    <td>{item.qtyPacks}</td>
                    <td>{formatMoney(item.pricePerPack)}</td>
                    <td>{formatMoney(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="invoice-totals">
            {selected.order?.subtotal !== undefined && (
              <span>Subtotal <strong>{formatMoney(selected.order.subtotal)}</strong></span>
            )}
            {selected.order?.bulkDiscount > 0 && (
              <span>Bulk discount <strong>-{formatMoney(selected.order.bulkDiscount)}</strong></span>
            )}
            <span className="invoice-grand">
              Total due <strong>{formatMoney(selected.amount)}</strong>
            </span>
            <span>
              Paid so far{" "}
              <strong>
                {formatMoney(
                  paymentsForInvoice(selected._id)
                    .filter((p) => COUNTED_STATUSES.includes(p.status))
                    .reduce((sum, p) => sum + Number(p.amount || 0), 0)
                )}
              </strong>
            </span>
          </div>

          {paymentsForInvoice(selected._id).length > 0 && (
            <div className="invoice-payments">
              <h3>Payments on this invoice</h3>
              <ul>
                {paymentsForInvoice(selected._id).map((payment) => (
                  <li key={payment._id}>
                    {formatMoney(payment.amount)} by {payment.method} —{" "}
                    {payment.status} —{" "}
                    {new Date(payment.paidAt).toLocaleDateString()}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="invoice-thanks">
            Thank you for ordering with SupplySphere. Payment is due within
            30 days of issue.
          </p>

          <div className="invoice-actions">
            <button className="button" type="button" onClick={() => window.print()}>
              Print invoice
            </button>
            {selected.status !== "paid" && orderIdOf(selected) && (
              <Link className="button" to={`/orders/${orderIdOf(selected)}?pay=1`}>
                <CreditCard size={18} /> Pay now
              </Link>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
