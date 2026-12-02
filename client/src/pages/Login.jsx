// Login page: email and password, or Continue with Google, returns a
// JWT via AuthContext. On success the buyer goes to the catalogue.
//
// Google Sign-In: the Google button returns an ID token, which is sent
// to the server for verification. If the Google account has no
// SupplySphere account yet, the server asks for business details
// (NEEDS_BUSINESS_DETAILS) and this page collects them, then retries
// with the same token. A Google-created account is pending approval,
// exactly like a normal registration.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building,
  LoaderCircle,
  LogIn,
  Package,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import GoogleSignInButton from "../components/GoogleSignInButton";

const BUSINESS_TYPES = [
  { value: "retailer", label: "Retailer" },
  { value: "school", label: "School" },
  { value: "office", label: "Office" },
];

export default function Login() {
  const { login, googleLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  // Business details for a first-time Google sign-in. The Google ID
  // token is kept so the retry can reuse it.
  const [needsBusiness, setNeedsBusiness] = useState(false);
  const [googleToken, setGoogleToken] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("school");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await login(email.trim().toLowerCase(), password);
    setBusy(false);
    if (result.ok) {
      navigate("/catalogue");
    } else {
      setError(result.error);
    }
  }

  async function handleGoogleToken(idToken) {
    setError("");
    setNotice("");
    setBusy(true);
    const result = await googleLogin(idToken);
    setBusy(false);
    if (result.ok) {
      if (result.message) {
        setNotice(result.message);
      }
      setTimeout(() => navigate("/catalogue"), 1200);
    } else if (result.code === "NEEDS_BUSINESS_DETAILS") {
      // New Google user: keep the token and ask for business details.
      setGoogleToken(idToken);
      setNeedsBusiness(true);
    } else {
      setError(result.error);
    }
  }

  async function handleBusinessSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await googleLogin(googleToken, {
      businessName: businessName.trim(),
      businessType,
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
          <LogIn size={26} />
        </span>
        <h2>Welcome back!</h2>
        <p>
          <Package size={17} /> Wholesale stationery, one click away.
        </p>
      </div>
      <div className="auth-form">
        <h1>Log in</h1>
        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}
        {needsBusiness ? (
          <form onSubmit={handleBusinessSubmit}>
            <p>
              <Building size={17} /> Your Google account is new here. Add
              your business details to create your business account. It
              will be pending approval, like any registration.
            </p>
            <label>
              Business name
              <input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
              />
            </label>
            <label>
              Business type
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
              >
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
                  <LoaderCircle size={18} className="spin" /> Creating account...
                </>
              ) : (
                <>
                  <Building size={18} /> Create business account
                </>
              )}
            </button>
          </form>
        ) : (
          <>
            <form onSubmit={handleSubmit}>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </label>
              <button className="button" type="submit" disabled={busy}>
                {busy ? (
                  <>
                    <LoaderCircle size={18} className="spin" /> Logging in...
                  </>
                ) : (
                  <>
                    <LogIn size={18} /> Log in
                  </>
                )}
              </button>
            </form>
            <p>
              <Link to="/forgot-password">Forgot password?</Link>
            </p>
            <div className="auth-divider">
              <span>or</span>
            </div>
            <GoogleSignInButton
              onToken={handleGoogleToken}
              onError={(message) => setError(message)}
              disabled={busy}
            />
          </>
        )}
        <p>
          No account yet?{" "}
          <Link to="/register">
            Register <ArrowRight size={15} />
          </Link>
        </p>
      </div>
    </div>
  );
}
