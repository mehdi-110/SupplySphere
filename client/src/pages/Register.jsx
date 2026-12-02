// Registration page: a business account for a retailer, school or
// office. The account is created with status "pending" — the supplier
// must approve it before wholesale prices and ordering unlock.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
          "Business account created. It is pending approval; wholesale prices and ordering unlock after the supplier approves it."
      );
      // Give the buyer a moment to read the notice, then show the catalogue.
      setTimeout(() => navigate("/catalogue"), 1500);
    } else {
      setError(result.error);
    }
  }

  return (
    <div className="form-page">
      <h1>Register a business account</h1>
      <p>
        For retailers, schools and offices buying in bulk. Your account is
        approved by the supplier before you can see wholesale prices or
        place orders.
      </p>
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
          Password (at least 8 characters)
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
          {busy ? "Registering..." : "Register business account"}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>.
      </p>
    </div>
  );
}
