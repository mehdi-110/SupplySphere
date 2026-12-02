// Email sending via SMTP (nodemailer). Free: plain SMTP, for example
// Gmail SMTP (smtp.gmail.com:587) with a Gmail app password.
//
// Configuration (server/.env) — credentials ONLY from env, never
// hardcoded and never logged:
//   SMTP_HOST — e.g. smtp.gmail.com
//   SMTP_PORT — e.g. 587
//   SMTP_USER — the mailbox that sends the mail
//   SMTP_PASS — the SMTP password / Gmail app password
//   SMTP_FROM — the From address shown to the recipient, e.g.
//               "SupplySphere <no-reply@ss.labthrust.com>"
//
// Design rule: email is optional for the server. If SMTP is not
// configured, isEmailConfigured() returns false and the OTP routes
// answer 503 ("Email is not configured") instead of crashing. The
// server starts and runs normally without email; only the OTP flows
// are unavailable. See docs/AUTH.md for the Gmail app-password steps.

const nodemailer = require("nodemailer");

let transporter = null;

function isEmailConfigured() {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
}

function getTransporter() {
  if (!isEmailConfigured()) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      // Port 465 uses implicit TLS; every other port (587) uses STARTTLS.
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

// Send a 6-digit verification code. Returns { ok: true } on success,
// { ok: false, reason: "email_not_configured" } when SMTP is not set
// up, or { ok: false, reason: "send_failed" } when the SMTP server
// rejects the message. Never throws into the request path.
async function sendOtpEmail(to, code, purpose) {
  const transport = getTransporter();
  if (!transport) {
    return { ok: false, reason: "email_not_configured" };
  }
  const subject =
    purpose === "reset"
      ? "SupplySphere password reset code"
      : "SupplySphere verification code";
  const intro =
    purpose === "reset"
      ? "Use this code to reset your SupplySphere password."
      : "Use this code to verify your email address and finish creating your SupplySphere business account.";
  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text:
        `${intro}\n\nYour code is: ${code}\n\n` +
        "The code expires in 10 minutes and can be used once. " +
        "If you did not ask for this code, you can ignore this email.",
      html:
        `<p>${intro}</p>` +
        `<p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">${code}</p>` +
        "<p>The code expires in 10 minutes and can be used once. " +
        "If you did not ask for this code, you can ignore this email.</p>",
    });
    return { ok: true };
  } catch (err) {
    console.error("Failed to send OTP email:", err.message);
    return { ok: false, reason: "send_failed" };
  }
}

module.exports = { isEmailConfigured, sendOtpEmail };
