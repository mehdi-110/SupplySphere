// Registration page: a business account for a retailer, school or
// office. The account is created with status "pending" — the supplier
// must approve it before wholesale prices and ordering unlock.
//
// Two steps when email is configured:
//   1. Business details — the form below.
//   2. Email verification — a 6-digit code is sent to the email address
//      and must be verified before the account is created.
// When email is not configured (local development), the OTP step is
// skipped automatically: the code is not sent, so the account is
// created straight away, as before. See docs/AUTH.md.
//
// The page also offers Continue with Google. A Google registration
// uses the business name and type from this form and creates the same
// pending account, with no password.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BadgePercent,
  Building,
  Check,
  LoaderCircle,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import GoogleSignInButton from "../components/GoogleSignInButton";
import OtpForm from "../components/OtpForm";
import { normalizePhone, phoneError } from "../utils/phone";

const BUSINESS_TYPES = [
  { value: "retailer", label: "Retailer" },
  { value: "school", label: "School" },
  { value: "office", label: "Office" },
];

export default function Register() {
  const { register, googleLogin, sendOtp } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    businessName: "",
    email: "",
    password: "",
    phone: "",
    address: "",
    businessType: "school",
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

  async function createAccount() {
    setBusy(true);
    const result = await register({
      ...form,
      phone: normalizePhone(form.phone),
      email: emailNormalized(),
    });
    setBusy(false);
    if (result.ok) {
      setNotice(
        result.message ||
          "Account created — pending approval. Prices unlock after approval."
      );
      // Give the buyer a moment to read the notice, then show the catalogue.
      setTimeout(() => navigate("/catalogue"), 1500);
    } else {
      setError(result.error);
      setStep("details");
    }
  }

  // Step 1 submit: try to send the signup OTP. If email is not
  // configured the server answers 503, and registration continues
  // without verification (local-development behaviour, see docs/AUTH.md).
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
    } else if (
      result.error &&
      result.error.includes("not configured")
    ) {
      await createAccount();
    } else {
      setError(result.error);
    }
  }

  // Step 2: the code is verified (server-side record). Create the
  // account; the server enforces the verified OTP before creating it.
  async function handleOtpVerified() {
    setError("");
    await createAccount();
  }

  async function handleGoogleToken(idToken) {
    setError("");
    setNotice("");
    if (!form.businessName.trim()) {
      setError("Enter your business name above before signing up with Google.");
      return;
    }
    setBusy(true);
    const result = await googleLogin(idToken, {
      businessName: form.businessName.trim(),
      businessType: form.businessType,
    });
    setBusy(false);
    if (result.ok) {
      setNotice(
        result.message ||
          "Account created — pending approval. Prices unlock after approval."
      );
      setTimeout(() => navigate("/catalogue"), 1500);
    } else {
      setError(result.error);
    }
  }

  return (
    <div className="auth-split">
      <div className="auth-visual">
        <span className="auth-icon">
          <UserPlus size={26} />
        </span>
        <h2>Join SupplySphere</h2>
        <p>
          <Building size={17} /> Schools, retailers and offices
        </p>
        <p>
          <BadgePercent size={17} /> Wholesale prices after approval.
        </p>
      </div>
      <div className="auth-form">
        <h1>Register</h1>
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
                <LoaderCircle size={18} className="spin" /> Creating your
                account...
              </p>
            )}
          </>
        ) : (
          <>
            <form onSubmit={handleDetailsSubmit}>
              <label>
                Your name <span className="req-star" aria-hidden="true">*</span>
                <input value={form.name} onChange={update("name")} required />
              </label>
              <label>
                Business name <span className="req-star" aria-hidden="true">*</span>
                <input value={form.businessName} onChange={update("businessName")} required />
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
              <label>
                Business type <span className="req-star" aria-hidden="true">*</span>
                <select value={form.businessType} onChange={update("businessType")}>
                  {BUSINESS_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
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
            <div className="auth-divider">
              <span>or</span>
            </div>
            <p className="muted">
              Signing up with Google uses the business name and type above.
            </p>
            <GoogleSignInButton
              onToken={handleGoogleToken}
              onError={(message) => setError(message)}
              disabled={busy}
            />
          </>
        )}
        <p>
          Have an account?{" "}
          <Link to="/login">
            Log in <ArrowRight size={15} />
          </Link>
        </p>
        <p>
          Are you a supplier?{" "}
          <Link to="/login?tab=supplier">
            Log in here <ArrowRight size={15} />
          </Link>
        </p>
      </div>
    </div>
  );
}
