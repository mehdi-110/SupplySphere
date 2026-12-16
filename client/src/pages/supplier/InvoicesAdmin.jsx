// Supplier invoices and payments: issue an invoice for an order,
// list invoices, and record a payment against an order.
// Uses POST /api/invoices {orderId}, GET /api/invoices,
// POST /api/payments {orderId, amount, method, reference} and
// GET /api/payments. Recording a payment that covers the order total
// marks the order paid (server-side); overpaying is rejected.
import { useCallback, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../api/client";
import { formatMoney } from "../../utils/money";

const PAYMENT_METHODS = ["bank-transfer", "cash", "cheque", "other"];

export default function InvoicesAdmin() {
  const [invoices, setInvoices] = useState([]);
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [orderId, setOrderId] = useState("");
  const [payment, setPayment] = useState({
    orderId: "",
    amount: "",
    method: "bank-transfer",
    reference: "",
  });

  const loadAll = useCallback(() => {
    setLoading(true);
    setError("");
    Promise.all([
      api.get("/invoices"),
      api.get("/orders"),
      api.get("/payments"),
    ])
      .then(([invoiceRes, orderRes, paymentRes]) => {
        setInvoices(invoiceRes.data);
        setOrders(orderRes.data);
        setPayments(paymentRes.data);
      })
      .catch((err) =>
        setError(apiErrorMessage(err, "Failed to load invoices"))
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const invoicedOrderIds = new Set(invoices.map((inv) => String(inv.order?._id || inv.order)));
  const uninvoicedOrders = orders.filter(
    (order) => !invoicedOrderIds.has(String(order._id))
  );

  async function handleIssueInvoice(event) {
    event.preventDefault();
    if (!orderId) return;
    setError("");
    setNotice("");
    try {
      const res = await api.post("/invoices", { orderId });
      setNotice(`Invoice ${res.data.invoiceNumber} has been issued.`);
      setOrderId("");
      loadAll();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not issue this invoice"));
    }
  }

  async function handleRecordPayment(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await api.post("/payments", {
        orderId: payment.orderId,
        amount: Number(payment.amount),
        method: payment.method,
        reference: payment.reference,
      });
      setNotice(`Payment of ${formatMoney(res.data.amount)} has been recorded.`);
      setPayment({ orderId: "", amount: "", method: "bank-transfer", reference: "" });
      loadAll();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not record this payment"));
    }
  }

  return (
    <div>
      <h1>Invoices and payments</h1>
      <p className="muted">
        Issue one invoice per order, then record payments against it. The
        order is marked paid once the recorded payments cover its total.
      </p>

      {loading && <p>Loading invoices...</p>}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <h2>Issue an invoice</h2>
      {uninvoicedOrders.length === 0 ? (
        <p>Every order already has an invoice.</p>
      ) : (
        <form className="form-page" onSubmit={handleIssueInvoice}>
          <label>
            Order <span className="req-star" aria-hidden="true">*</span>
            <select
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
            >
              <option value="">Choose an order</option>
              {uninvoicedOrders.map((order) => (
                <option key={order._id} value={order._id}>
                  Order {String(order._id).slice(-6).toUpperCase()} -{" "}
                  {formatMoney(order.total)} (
                  {order.buyer
                    ? order.buyer.businessName || order.buyer.name
                    : "Unknown buyer"}
                  )
                </option>
              ))}
            </select>
          </label>
          <button className="button" type="submit">
            Issue invoice (due in 30 days)
          </button>
        </form>
      )}

      <h2>Invoices</h2>
      {invoices.length === 0 ? (
        <p>No invoices yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Buyer</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Due</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice._id}>
                <td>{invoice.invoiceNumber}</td>
                <td>
                  {invoice.buyer
                    ? invoice.buyer.businessName || invoice.buyer.name
                    : "Unknown buyer"}
                </td>
                <td>{formatMoney(invoice.amount)}</td>
                <td>{invoice.status}</td>
                <td>
                  {invoice.dueAt
                    ? new Date(invoice.dueAt).toLocaleDateString()
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Record a payment</h2>
      <form className="form-page" onSubmit={handleRecordPayment}>
        <label>
          Order <span className="req-star" aria-hidden="true">*</span>
          <select
            required
            value={payment.orderId}
            onChange={(e) => setPayment({ ...payment, orderId: e.target.value })}
          >
            <option value="">Choose an order</option>
            {orders.map((order) => (
              <option key={order._id} value={order._id}>
                Order {String(order._id).slice(-6).toUpperCase()} -{" "}
                {formatMoney(order.total)} ({order.paymentStatus})
              </option>
            ))}
          </select>
        </label>
        <label>
          Amount <span className="req-star" aria-hidden="true">*</span>
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            value={payment.amount}
            onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
          />
        </label>
        <label>
          Method <span className="req-star" aria-hidden="true">*</span>
          <select
            value={payment.method}
            onChange={(e) => setPayment({ ...payment, method: e.target.value })}
          >
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
        </label>
        <label>
          Reference (for example a bank transaction ID) <span className="optional-tag">(optional)</span>
          <input
            value={payment.reference}
            onChange={(e) =>
              setPayment({ ...payment, reference: e.target.value })
            }
          />
        </label>
        <button className="button" type="submit">
          Record payment
        </button>
      </form>

      <h2>Payments recorded</h2>
      {payments.length === 0 ? (
        <p>No payments recorded yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Amount</th>
              <th>Method</th>
              <th>Reference</th>
              <th>Paid on</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((item) => (
              <tr key={item._id}>
                <td>{formatMoney(item.amount)}</td>
                <td>{item.method}</td>
                <td>{item.reference || "-"}</td>
                <td>
                  {item.paidAt
                    ? new Date(item.paidAt).toLocaleDateString()
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
