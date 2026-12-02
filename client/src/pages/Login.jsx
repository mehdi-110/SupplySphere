// Login page: email and password, returns a JWT via AuthContext.
// On success the buyer goes to the catalogue.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LoaderCircle, LogIn, Package } from "lucide-react";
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
          No account yet?{" "}
          <Link to="/register">
            Register <ArrowRight size={15} />
          </Link>
        </p>
      </div>
    </div>
  );
}
