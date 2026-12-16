// Login page: email and password, or Continue with Google, returns a
// JWT via AuthContext.
//
// Three tabs — Buyer Login, Supplier Login and Admin Login — so
// everyone can see where they belong. A buyer goes to the catalogue
// on success; a supplier goes to the supplier dashboard (/supplier);
// the admin goes to the admin panel (/admin). The role comes from the
// logged-in user, so the same form works on every tab.
//
// Google Sign-In: the Google button returns an ID token, which is sent
// to the server for verification. If the Google account has no
// SupplySphere account yet, the server asks for business details
// (NEEDS_BUSINESS_DETAILS) and this page collects them, then retries
// with the same token. A Google-created account is a buyer pending
// approval, exactly like a normal registration — so on the Supplier
// tab that case is an error instead ("no supplier account exists for
// this Google account"), never a business-details form. The Admin tab
// has no Google button at all: admins sign in with email and password
// only, so a Google account can never become an admin by signing in.
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  Building,
  LoaderCircle,
  LogIn,
  Package,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import GoogleSignInButton from "../components/GoogleSignInButton";

const BUSINESS_TYPES = [
  { value: "retailer", label: "Retailer" },
  { value: "school", label: "School" },
  { value: "office", label: "Office" },
];

// Where a signed-in user lands, by role.
function landingFor(user) {
  if (!user) return "/catalogue";
  if (user.role === "admin") return "/admin";
  if (user.role === "supplier") return "/supplier";
  return "/catalogue";
}

const TABS = [
  {
    id: "buyer",
    label: "Buyer Login",
    icon: ShoppingBag,
    note: "Retailers, schools and offices log in here to order at wholesale prices.",
    heading: "Welcome back!",
  },
  {
    id: "supplier",
    label: "Supplier Login",
    icon: Briefcase,
    note: "Supplier staff log in here to manage buyers, products, orders and invoices.",
    heading: "Supplier sign-in",
  },
  {
    id: "admin",
    label: "Admin Login",
    icon: ShieldCheck,
    note: "Admins log in here to approve new suppliers and buyers, and manage orders and products.",
    heading: "Admin sign-in",
  },
];

function tabFromParams(searchParams) {
  const tab = searchParams.get("tab");
  if (tab === "supplier" || tab === "admin") return tab;
  return "buyer";
}

export default function Login() {
  const { login, googleLogin } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // ?tab=supplier or ?tab=admin pre-selects that tab (header/footer
  // links); anything else is the Buyer tab.
  const [tab, setTab] = useState(() => tabFromParams(searchParams));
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

  const isSupplierTab = tab === "supplier";
  const isAdminTab = tab === "admin";
  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];
  const ActiveIcon = activeTab.icon;

  // Follow ?tab= when the link is tapped while already on /login
  // (header/footer links), so the tab always matches the URL.
  useEffect(() => {
    setTab(tabFromParams(searchParams));
  }, [searchParams]);

  function switchTab(nextTab) {
    setTab(nextTab);
    setError("");
    setNotice("");
    setNeedsBusiness(false);
    setSearchParams(
      nextTab === "buyer" ? {} : { tab: nextTab },
      { replace: true }
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await login(email.trim().toLowerCase(), password);
    setBusy(false);
    if (result.ok) {
      navigate(landingFor(result.user));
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
      const destination = landingFor(result.user);
      setTimeout(() => navigate(destination), 1200);
    } else if (result.code === "NEEDS_BUSINESS_DETAILS") {
      if (isSupplierTab) {
        // A Google account with no SupplySphere account is a new
        // buyer, never a supplier — say so plainly instead of
        // offering a business-details form on this tab.
        setError(
          "No supplier account exists for this Google account — use email login or contact the supplier."
        );
        return;
      }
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
          <ActiveIcon size={26} />
        </span>
        <h2>{activeTab.heading}</h2>
        <p>
          <Package size={17} /> Wholesale stationery, one click away.
        </p>
      </div>
      <div className="auth-form">
        <h1>Log in</h1>
        <div className="auth-tabs" role="tablist" aria-label="Log in as">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? "auth-tab auth-tab-active" : "auth-tab"}
                onClick={() => switchTab(t.id)}
              >
                <Icon size={17} /> {t.label}
              </button>
            );
          })}
        </div>
        <p className="auth-tab-note">{activeTab.note}</p>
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
              Business name <span className="req-star" aria-hidden="true">*</span>
              <input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
              />
            </label>
            <label>
              Business type <span className="req-star" aria-hidden="true">*</span>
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
                Email <span className="req-star" aria-hidden="true">*</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Password <span className="req-star" aria-hidden="true">*</span>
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
            {isAdminTab ? (
              <p className="muted">
                <ShieldCheck size={15} /> Admins sign in with email and
                password only.
              </p>
            ) : (
              <>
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
          </>
        )}
        <p>
          No account yet?{" "}
          <Link to="/register">
            Register <ArrowRight size={15} />
          </Link>
        </p>
        <p>
          {isAdminTab ? (
            <>
              Buying for a business?{" "}
              <Link to="/login">
                Buyer login <ArrowRight size={15} />
              </Link>
            </>
          ) : isSupplierTab ? (
            <>
              Buying for a business?{" "}
              <Link to="/login">
                Buyer login <ArrowRight size={15} />
              </Link>
            </>
          ) : (
            <>
              Are you a supplier?{" "}
              <Link to="/login?tab=supplier">
                Supplier login <ArrowRight size={15} />
              </Link>
            </>
          )}
        </p>
        {!isAdminTab && (
          <p>
            Want to sell as a supplier?{" "}
            <Link to="/register-supplier">
              Apply here <ArrowRight size={15} />
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
