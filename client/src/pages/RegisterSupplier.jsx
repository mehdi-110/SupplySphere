// Supplier application page: a wholesaler applies for a supplier
// account. The account is created with role "supplier" and status
// "pending" — the admin must approve it (from the admin panel) before
// any supplier route works. Until then the supplier area shows a
// "pending approval" message instead of the dashboard.
//
// Two steps when email is configured:
//   1. Business details — the form below.
//   2. Email verification — a 6-digit code is sent to the email address
//      and must be verified before the application is created.
// When email is not configured (local development), the OTP step is
// skipped automatically, exactly like buyer registration.
// See docs/ADMIN.md.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  Building,
  Check,
  LoaderCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import OtpForm from "../components/OtpForm";
import { normalizePhone, phoneError } from "../utils/phone";

export default function RegisterSupplier() {
  const { registerSupplier, sendOtp } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    businessName: "",
    email: "",
    password: "",
    phone: "",
    address: "",
  });
  const [step, setStep] = useState("details");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function update(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  function emailNormalized() {
    return form.email.trim().toLowerCase();
  }

  async function createApplication() {
    setBusy(true);
    const result = await registerSupplier({
      ...form,
      phone: normalizePhone(form.phone),
      email: emailNormalized(),
    });
    setBusy(false);
    if (result.ok) {
      setNotice(
        result.message ||
          "Application received — pending admin approval. Supplier tools unlock after approval."
      );
      setTimeout(() => navigate("/login?tab=supplier"), 2000);
    } else {
      setError(result.error);
      setStep("details");
    }
  }

  // Step 1 submit: try to send the signup OTP. If email is not
  // configured the server answers 503, and the application continues
  // without verification (local-development behaviour).
  async function handleDetailsSubmit(event) {
    event.preventDefault();
    const pErr = phoneError(form.phone);
    if (pErr) { setError(pErr); return; }
    setError("");
    setNotice("");
    setBusy(true);
    const result = await sendOtp(emailNormalized(), "signup");
    setBusy(false);
    if (result.ok) {
      setStep("otp");
    } else if (result.error && result.error.includes("not configured")) {
      await createApplication();
    } else {
      setError(result.error);
    }
  }

  // Step 2: the code is verified (server-side record). Create the
  // application; the server enforces the verified OTP before creating it.
  async function handleOtpVerified() {
    setError("");
    await createApplication();
  }

  return (
    <div className="auth-split">
      <div className="auth-visual">
        <span className="auth-icon">
          <Briefcase size={26} />
        </span>
        <h2>Sell on SupplySphere</h2>
        <p>
          <Building size={17} /> Apply as a supplier
        </p>
        <p>
          <Check size={17} /> Approved by the admin, then start selling.
        </p>
      </div>
      <div className="auth-form">
        <h1>Supplier application</h1>
        <p className="muted">
          Your application goes to the admin for approval. Supplier tools
          unlock only after approval.
        </p>
        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}
        {step === "otp" ? (
          <>
            <h2>Verify your email</h2>
            <OtpForm
              email={emailNormalized()}
              purpose="signup"
              alreadySent
              onVerified={handleOtpVerified}
              onBack={() => setStep("details")}
            />
            {busy && (
              <p>
                <LoaderCircle size={18} className="spin" /> Sending your
                application...
              </p>
            )}
          </>
        ) : (
          <form onSubmit={handleDetailsSubmit}>
            <label>
              Your name <span className="req-star" aria-hidden="true">*</span>
              <input value={form.name} onChange={update("name")} required />
            </label>
            <label>
              Business name <span className="req-star" aria-hidden="true">*</span>
              <input
                value={form.businessName}
                onChange={update("businessName")}
                required
              />
            </label>
            <label>
              Email <span className="req-star" aria-hidden="true">*</span>
              <input
                type="email"
                value={form.email}
                onChange={update("email")}
                required
                autoComplete="email"
              />
            </label>
            <label>
              Password (8+ characters) <span className="req-star" aria-hidden="true">*</span>
              <input
                type="password"
                value={form.password}
                onChange={update("password")}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label>
              Phone (WhatsApp) <span className="req-star" aria-hidden="true">*</span>
              <input value={form.phone} onChange={update("phone")} required placeholder="03xxxxxxxxx" autoComplete="tel" />
            </label>
            <label>
              Address <span className="optional-tag">(optional)</span>
              <input value={form.address} onChange={update("address")} />
            </label>
            <button className="button" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Sending code...
                </>
              ) : (
                <>
                  <Check size={18} /> Continue
                </>
              )}
            </button>
          </form>
        )}
        <p>
          Already have a supplier account?{" "}
          <Link to="/login?tab=supplier">
            Log in <ArrowRight size={15} />
          </Link>
        </p>
        <p>
          Buying for a business?{" "}
          <Link to="/register">
            Register as a buyer <ArrowRight size={15} />
          </Link>
        </p>
      </div>
    </div>
  );
}
