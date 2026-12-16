// Reusable email OTP step: send a 6-digit code, enter it, verify it.
//
// Props:
//   email     — the address the code was / will be sent to
//   purpose   — "signup" or "reset" (sent to the API)
//   onVerified(code) — called with the verified code when verification
//                      succeeds. The parent uses the code for the next
//                      step (reset-password) or relies on the server-side
//                      verified record (register).
//   onBack    — optional, called when the user goes back to edit the email
//
// Behaviour: sends the code when it first appears, shows a 60-second
// resend timer, and shows the server's error messages. No emoji —
// Lucide icons only, matching the rest of the app.
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, LoaderCircle, MailCheck, Send } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const RESEND_SECONDS = 60;

export default function OtpForm({ email, purpose, onVerified, onBack, alreadySent }) {
  const { sendOtp, verifyOtp } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  // Register already sent the code on step 1 (alreadySent): show the
  // input immediately and do NOT send again. Sending again hits the
  // server's 60s resend limit (429), which used to hide the input
  // entirely and leave the user with nowhere to type the code.
  const [sent, setSent] = useState(Boolean(alreadySent));
  const [secondsLeft, setSecondsLeft] = useState(
    alreadySent ? RESEND_SECONDS : 0
  );
  const sentOnce = useRef(Boolean(alreadySent));

  const sendCode = useCallback(async () => {
    setError("");
    setNotice("");
    setSending(true);
    const result = await sendOtp(email, purpose);
    setSending(false);
    if (result.ok) {
      setSent(true);
      setNotice(result.message || "Verification code sent. It expires in 10 minutes.");
      setSecondsLeft(RESEND_SECONDS);
    } else if (result.status === 429) {
      // A code was already sent moments ago: it is still valid, so
      // show the input and run the countdown instead of an error.
      setSent(true);
      setNotice("Verification code sent. It expires in 10 minutes.");
      setSecondsLeft(result.retryAfterSeconds || RESEND_SECONDS);
    } else {
      setError(result.error);
    }
  }, [email, purpose, sendOtp]);

  // Send the first code automatically when the step appears,
  // unless the parent already sent it.
  useEffect(() => {
    if (!sentOnce.current) {
      sentOnce.current = true;
      sendCode();
    }
  }, [sendCode]);

  // Resend countdown.
  useEffect(() => {
    if (secondsLeft <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  async function handleVerify(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setVerifying(true);
    const result = await verifyOtp(email, code.trim(), purpose);
    setVerifying(false);
    if (result.ok) {
      onVerified(code.trim());
    } else {
      setError(result.error);
    }
  }

  return (
    <div>
      <p>
        <MailCheck size={17} /> We sent a 6-digit code to <strong>{email}</strong>.
        It expires in 10 minutes.
      </p>
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
      {sent && (
        <form onSubmit={handleVerify}>
          <label>
            Verification code <span className="req-star" aria-hidden="true">*</span>
            <input
              className="otp-input"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
              }
              required
              minLength={6}
              maxLength={6}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
            />
          </label>
          <button className="button" type="submit" disabled={verifying}>
            {verifying ? (
              <>
                <LoaderCircle size={18} className="spin" /> Verifying...
              </>
            ) : (
              <>
                <KeyRound size={18} /> Verify code
              </>
            )}
          </button>
        </form>
      )}
      <p>
        <button
          className="button button-link"
          type="button"
          onClick={sendCode}
          disabled={sending || secondsLeft > 0}
        >
          <Send size={15} />{" "}
          {sending
            ? "Sending..."
            : secondsLeft > 0
              ? `Resend code in ${secondsLeft}s`
              : "Resend code"}
        </button>
        {onBack && (
          <>
            {" "}
            <button className="button button-link" type="button" onClick={onBack}>
              Change email
            </button>
          </>
        )}
      </p>
    </div>
  );
}
