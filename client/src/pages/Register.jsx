// Registration page: a business account for a retailer, school or
// office. The account is created with status "pending" — the supplier
// must approve it before wholesale prices and ordering unlock.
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

const BUSINESS_TYPES = [
  { value: "retailer", label: "Retailer" },
  { value: "school", label: "School" },
  { value: "office", label: "Office" },
];

export default function Register() {
  const { register } = useAuth();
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
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function update(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    const result = await register({
      ...form,
      email: form.email.trim().toLowerCase(),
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
        <form onSubmit={handleSubmit}>
          <label>
            Your name
            <input value={form.name} onChange={update("name")} required />
          </label>
          <label>
            Business name
            <input value={form.businessName} onChange={update("businessName")} required />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={update("email")}
              required
              autoComplete="email"
            />
          </label>
          <label>
            Password (8+ characters)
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
            Phone
            <input value={form.phone} onChange={update("phone")} />
          </label>
          <label>
            Address
            <input value={form.address} onChange={update("address")} />
          </label>
          <label>
            Business type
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
                <LoaderCircle size={18} className="spin" /> Registering...
              </>
            ) : (
              <>
                <Check size={18} /> Create account
              </>
            )}
          </button>
        </form>
        <p>
          Have an account?{" "}
          <Link to="/login">
            Log in <ArrowRight size={15} />
          </Link>
        </p>
      </div>
    </div>
  );
}
