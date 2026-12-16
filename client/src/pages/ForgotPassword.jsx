// Forgot password page: reset the password with an email OTP.
//
// Three steps:
//   1. Enter the account email — a 6-digit code is sent to it.
//   2. Enter the code to verify it.
//   3. Choose a new password (8+ characters).
// The code is single-use and expires in 10 minutes. It also works for
// Google-only accounts: resetting sets a password, so the account can
// then log in with email and password too.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  KeyRound,
  LoaderCircle,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import OtpForm from "../components/OtpForm";

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [step, setStep] = useState("email");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function handleEmailSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setStep("otp");
  }

  async function handleResetSubmit(event) {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setBusy(true);
    const result = await resetPassword(
      email.trim().toLowerCase(),
      code,
      newPassword
    );
    setBusy(false);
    if (result.ok) {
      setNotice(result.message || "Password reset.");
      setTimeout(() => navigate("/login"), 1500);
    } else {
      setError(result.error);
    }
  }

  return (
    <div className="auth-split">
      <div className="auth-visual">
        <span className="auth-icon">
          <KeyRound size={26} />
        </span>
        <h2>Reset your password</h2>
        <p>
          <ShieldCheck size={17} /> A code is sent to your email to prove
          it is yours.
        </p>
      </div>
      <div className="auth-form">
        <h1>Forgot password</h1>
        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}
        {step === "email" && (
          <form onSubmit={handleEmailSubmit}>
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
            <button className="button" type="submit">
              <Mail size={18} /> Send verification code
            </button>
          </form>
        )}
        {step === "otp" && (
          <OtpForm
            email={email.trim().toLowerCase()}
            purpose="reset"
            onVerified={(verifiedCode) => {
              setCode(verifiedCode);
              setStep("password");
            }}
            onBack={() => setStep("email")}
          />
        )}
        {step === "password" && (
          <form onSubmit={handleResetSubmit}>
            <p>
              Code verified for <strong>{email.trim().toLowerCase()}</strong>.
              Choose a new password.
            </p>
            <label>
              New password (8+ characters) <span className="req-star" aria-hidden="true">*</span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirm new password <span className="req-star" aria-hidden="true">*</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <button className="button" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Resetting...
                </>
              ) : (
                <>
                  <KeyRound size={18} /> Reset password
                </>
              )}
            </button>
          </form>
        )}
        <p>
          Remembered it?{" "}
          <Link to="/login">
            Log in <ArrowRight size={15} />
          </Link>
        </p>
      </div>
    </div>
  );
}
