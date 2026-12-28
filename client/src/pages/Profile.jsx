// Profile page: buyer, supplier and admin can view and edit their
// own profile (name, business name, phone, address, business type)
// and change their password. Email, role and approval status are
// shown read-only — they cannot be changed here.
import { useEffect, useState } from "react";
import { Check, LoaderCircle, UserRound } from "lucide-react";
import api, { apiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { normalizePhone, phoneError } from "../utils/phone";

const BUSINESS_TYPES = [
  { value: "retailer", label: "Retailer" },
  { value: "school", label: "School" },
  { value: "office", label: "Office" },
];

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwNotice, setPwNotice] = useState("");

  useEffect(() => {
    api
      .get("/auth/me")
      .then((res) => {
        const u = res.data.user;
        setForm({
          name: u.name || "",
          businessName: u.businessName || "",
          phone: u.phone || "",
          address: u.address || "",
          businessType: u.businessType || "retailer",
        });
      })
      .catch((err) => setError(apiErrorMessage(err, "Failed to load profile")));
  }, []);

  const update = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  async function handleSave(e) {
    e.preventDefault();
    const pErr = phoneError(form.phone);
    if (pErr) { setError(pErr); return; }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api.put("/auth/me", { ...form, phone: normalizePhone(form.phone) });
      updateUser(res.data.user);
      setNotice("Profile saved successfully.");
    } catch (err) {
      setError(apiErrorMessage(err, "Failed to save profile"));
    } finally {
      setBusy(false);
    }
  }

  async function handlePassword(e) {
    e.preventDefault();
    setPwBusy(true);
    setPwError("");
    setPwNotice("");
    try {
      await api.post("/auth/change-password", pw);
      setPw({ currentPassword: "", newPassword: "" });
      setPwNotice("Password changed successfully.");
    } catch (err) {
      setPwError(apiErrorMessage(err, "Failed to change password"));
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">
        <UserRound size={26} /> My profile
      </h1>
      <div className="form-page" style={{ marginBottom: "1.5rem" }}>
        {user && (
          <p className="muted" style={{ marginTop: 0 }}>
            {user.email} &middot; Role: <strong>{user.role}</strong> &middot;
            Status: <strong>{user.status}</strong>
          </p>
        )}
        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}
        {!form && !error && (
          <p className="loading-line">
            <LoaderCircle size={18} className="spin" /> Loading profile...
          </p>
        )}
        {form && (
          <form onSubmit={handleSave}>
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
              Phone (WhatsApp) <span className="req-star" aria-hidden="true">*</span>
              <input
                value={form.phone}
                onChange={update("phone")}
                required
                placeholder="03xxxxxxxxx"
                autoComplete="tel"
              />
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
                  <LoaderCircle size={18} className="spin" /> Saving...
                </>
              ) : (
                <>
                  <Check size={18} /> Save profile
                </>
              )}
            </button>
          </form>
        )}
      </div>
      <div className="form-page">
        <h2 style={{ marginTop: 0 }}>Change password</h2>
        {pwError && <p className="error">{pwError}</p>}
        {pwNotice && <p className="notice">{pwNotice}</p>}
        <form onSubmit={handlePassword}>
          <label>
            Current password <span className="req-star" aria-hidden="true">*</span>
            <input
              type="password"
              value={pw.currentPassword}
              onChange={(e) =>
                setPw((p) => ({ ...p, currentPassword: e.target.value }))
              }
              required
              autoComplete="current-password"
            />
          </label>
          <label>
            New password (8+ characters){" "}
            <span className="req-star" aria-hidden="true">*</span>
            <input
              type="password"
              value={pw.newPassword}
              onChange={(e) =>
                setPw((p) => ({ ...p, newPassword: e.target.value }))
              }
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>
          <button className="button" type="submit" disabled={pwBusy}>
            {pwBusy ? (
              <>
                <LoaderCircle size={18} className="spin" /> Changing...
              </>
            ) : (
              <>
                <Check size={18} /> Change password
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
