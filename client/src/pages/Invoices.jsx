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
        <article className="invoice-detail">
          <h2>Invoice {selected.invoiceNumber}</h2>
          <p>
            Status: <strong>{selected.status}</strong>
          </p>
          <p>Amount: {formatMoney(selected.amount)}</p>
          <p>
            Issued:{" "}
            {selected.issuedAt
              ? new Date(selected.issuedAt).toLocaleDateString()
              : "-"}
          </p>
          <p>
            Due:{" "}
            {selected.dueAt
              ? new Date(selected.dueAt).toLocaleDateString()
              : "-"}
          </p>
          {selected.paidAt && (
            <p>
              Paid: {new Date(selected.paidAt).toLocaleDateString()}
            </p>
          )}
          {selected.status !== "paid" && orderIdOf(selected) && (
            <p>
              <Link className="button" to={`/orders/${orderIdOf(selected)}?pay=1`}>
                <CreditCard size={18} /> Pay now
              </Link>
            </p>
          )}
          <h3>Payments on this invoice</h3>
          {paymentsForInvoice(selected._id).length === 0 ? (
            <p>No payments recorded yet.</p>
          ) : (
            <ul>
              {paymentsForInvoice(selected._id).map((payment) => (
                <li key={payment._id}>
                  {formatMoney(payment.amount)} by {payment.method}
                  {" — "}
                  {payment.status}
                  {" — "}
                  {new Date(payment.paidAt).toLocaleDateString()}
                </li>
              ))}
            </ul>
          )}
        </article>
      )}
    </div>
  );
}
