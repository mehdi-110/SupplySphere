// Login page: email and password, returns a JWT via AuthContext.
// On success the buyer goes to the catalogue.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  return (
    <div className="form-page">
      <h1>Log in</h1>
      <p>Log in to your SupplySphere business account.</p>
      {error && <p className="error">{error}</p>}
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
          {busy ? "Logging in..." : "Log in"}
        </button>
      </form>
      <p>
        No business account yet? <Link to="/register">Register one</Link>.
      </p>
    </div>
  );
}
