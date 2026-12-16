// PayForOrder — pay for an unpaid order, shown in the order detail.
//
// PayFast: the server starts the payment and returns the PayFast
// checkout URL plus an auto-submit form. The buyer is sent to
// PayFast's page; card numbers and wallet PINs never touch this site.
// JazzCash / Easypaisa / bank transfer: the buyer sends the money to
// the supplier's number or account shown here, then submits the
// transaction ID. The payment stays "pending" until supplier staff
// verify it, so it never counts before it is real. Cash on delivery
// needs no advance payment, so it only shows an information note.
//
// The amount still due is computed from the buyer's payments
// (GET /api/payments); only "recorded" and "verified" payments count.
import { useEffect, useRef, useState } from "react";
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  LoaderCircle,
  Smartphone,
} from "lucide-react";
import api, { apiErrorMessage } from "../api/client";
import { formatMoney } from "../utils/money";
import PaymentMethodPicker, {
  paymentMethodLabel,
} from "./PaymentMethodPicker";

const MANUAL_ICONS = {
  jazzcash: Smartphone,
  easypaisa: Smartphone,
  "bank-transfer": Landmark,
  cod: Banknote,
  payfast: CreditCard,
};

export default function PayForOrder({ order, onPaid }) {
  const [methods, setMethods] = useState(null);
  const [method, setMethod] = useState(order.paymentMethod || "payfast");
  const [paidSoFar, setPaidSoFar] = useState(0);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [payfastForm, setPayfastForm] = useState(null);
  const formRef = useRef(null);

  useEffect(() => {
    api
      .get("/payments/methods")
      .then((res) => setMethods(Array.isArray(res.data) ? res.data : null))
      .catch(() => setMethods(null));
    api
      .get("/payments")
      .then((res) => {
        const paid = res.data
          .filter(
            (p) =>
              (p.order === order._id ||
                (p.order && p.order._id === order._id)) &&
              ["recorded", "verified"].includes(p.status)
          )
          .reduce((sum, p) => sum + Number(p.amount || 0), 0);
        setPaidSoFar(paid);
      })
      .catch(() => setPaidSoFar(0));
  }, [order._id]);

  // Once PayFast returns the checkout form, submit it so the buyer
  // lands on PayFast's payment page without another click.
  useEffect(() => {
    if (payfastForm && formRef.current) {
      formRef.current.submit();
    }
  }, [payfastForm]);

  const due = Math.max(0, Math.round((order.total - paidSoFar) * 100) / 100);
  const details = methods ? methods.manualDetails || {} : {};
  const payfastConfigured = methods ? methods.payfastConfigured : true;

  function manualTarget() {
    if (method === "jazzcash") {
      return details.jazzcashNumber
        ? `JazzCash number: ${details.jazzcashNumber}`
        : "Ask the supplier for the JazzCash number.";
    }
    if (method === "easypaisa") {
      return details.easypaisaNumber
        ? `Easypaisa number: ${details.easypaisaNumber}`
        : "Ask the supplier for the Easypaisa number.";
    }
    if (method === "bank-transfer") {
      if (details.bankAccountNumber) {
        return `${details.bankName ? `${details.bankName} — ` : ""}${
          details.bankAccountTitle ? `${details.bankAccountTitle}, ` : ""
        }Account: ${details.bankAccountNumber}`;
      }
      return "Ask the supplier for the bank account details.";
    }
    return "";
  }

  async function handlePayFast() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await api.post("/payments/payfast/initiate", {
        orderId: order._id,
        amount: due,
      });
      setPayfastForm({
        url: res.data.checkoutUrl,
        fields: res.data.formFields,
      });
    } catch (err) {
      setError(apiErrorMessage(err, "Could not start the PayFast payment"));
    } finally {
      setBusy(false);
    }
  }

  async function handleManual(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api.post("/payments/manual", {
        orderId: order._id,
        method,
        amount: due,
        reference,
      });
      setNotice(
        "Payment submitted. The supplier will verify your transaction ID and mark the order paid."
      );
      setReference("");
      if (onPaid) {
        onPaid();
      }
    } catch (err) {
      setError(apiErrorMessage(err, "Could not submit the payment"));
    } finally {
      setBusy(false);
    }
  }

  if (due <= 0) {
    return null;
  }

  const ManualIcon = MANUAL_ICONS[method] || Smartphone;

  return (
    <section className="pay-for-order">
      <h3>
        <CreditCard size={19} /> Pay for this order
      </h3>
      <p>
        Amount due: <strong>{formatMoney(due)} PKR</strong>
        {paidSoFar > 0 && (
          <> (paid so far: {formatMoney(paidSoFar)} PKR)</>
        )}
      </p>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      <PaymentMethodPicker value={method} onChange={setMethod} disabled={busy} />

      {method === "payfast" && (
        <div className="payment-actions">
          {!payfastConfigured && (
            <p className="error">
              PayFast is not set up yet. Choose another method or ask the
              supplier to add the PayFast merchant details.
            </p>
          )}
          <button
            className="button"
            type="button"
            disabled={busy || !payfastConfigured}
            onClick={handlePayFast}
          >
            {busy ? (
              <>
                <LoaderCircle size={18} className="spin" /> Starting...
              </>
            ) : (
              <>
                <CreditCard size={18} /> Pay {formatMoney(due)} PKR with PayFast
              </>
            )}
          </button>
          <p className="muted">
            You pay on PayFast&apos;s secure page by card, JazzCash, Easypaisa
            or bank account.
          </p>
          {payfastForm && (
            <form
              ref={formRef}
              action={payfastForm.url}
              method="POST"
              className="hidden-form"
            >
              {Object.entries(payfastForm.fields).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
            </form>
          )}
        </div>
      )}

      {["jazzcash", "easypaisa", "bank-transfer"].includes(method) && (
        <form onSubmit={handleManual} className="payment-actions">
          <p>
            <ManualIcon size={18} /> {manualTarget()}
          </p>
          <label>
            Transaction ID / reference <span className="req-star" aria-hidden="true">*</span>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. 1234567890"
              required
              minLength={3}
            />
          </label>
          <button className="button" type="submit" disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle size={18} className="spin" /> Submitting...
              </>
            ) : (
              <>
                <Check size={18} /> Submit {paymentMethodLabel(method)} payment
                of {formatMoney(due)} PKR
              </>
            )}
          </button>
          <p className="muted">
            The payment stays pending until the supplier verifies your
            transaction ID.
          </p>
        </form>
      )}

      {method === "cod" && (
        <p className="payment-note">
          <Banknote size={18} /> No advance payment needed. Pay in cash when
          your order is delivered.
        </p>
      )}
    </section>
  );
}
