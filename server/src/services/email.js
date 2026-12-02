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
//
// Email design: one clean template for both purposes (signup
// verification and password reset), modelled on the plain,
// readable style of a reset-code mail — brand name on top, one
// heading, the code in large bold type, a short "do not share"
// line, a "Didn't request this?" note, then a dashed divider and
// the copyright line. No images, no buttons, no emoji, inline
// styles only, so it renders the same in every mail client.
// Subject carries the code first, e.g. "482915 is your reset
// password code", so the code is visible in the inbox list.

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

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Format a date the way the reference mail shows it, e.g.
// "02 December 2026, 23:11 +05" (Pakistan time, Asia/Karachi).
function formatRequestedAt(date) {
  const when = date instanceof Date ? date : new Date(date);
  const datePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(when);
  const timePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(when);
  return `${datePart}, ${timePart} +05`;
}

// Build the OTP email (subject, plain text and HTML) for one purpose.
// purpose is "reset" or "signup". requestInfo is optional:
// { ip, requestedAt } — ip is only shown when the caller supplies
// it; no location is ever guessed or added.
function buildOtpEmail(code, purpose, requestInfo) {
  const isReset = purpose === "reset";
  const subject = isReset
    ? `${code} is your reset password code`
    : `${code} is your verification code`;
  const heading = isReset ? "Reset password code" : "Verification code";
  const intro = isReset
    ? "Use this code to reset your SupplySphere password."
    : "Use this code to verify your email address and finish creating your SupplySphere business account.";

  const requestedAt =
    requestInfo && requestInfo.requestedAt
      ? formatRequestedAt(requestInfo.requestedAt)
      : formatRequestedAt(new Date());
  const requestedFrom =
    requestInfo && requestInfo.ip
      ? `This code was requested from ${requestInfo.ip} at ${requestedAt}.`
      : `This code was requested at ${requestedAt}.`;

  const text =
    `SupplySphere\n\n${heading}\n\n` +
    `Enter the following code when prompted:\n\n${code}\n\n` +
    `To protect your account, do not share this code.\n\n` +
    `The code expires in 10 minutes and can be used once.\n\n` +
    `Didn't request this?\n${requestedFrom} ` +
    `If you didn't make this request, you can safely ignore this email.\n\n` +
    `© ${new Date().getFullYear()} SupplySphere`;

  const html =
    `<div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; background-color: #ffffff; margin: 0; padding: 40px 24px;">` +
    `<div style="max-width: 600px; margin: 0 auto;">` +
    `<p style="margin: 0 0 32px 0; font-size: 15px; font-weight: bold; color: #0b1e4b;">SupplySphere</p>` +
    `<h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: bold; color: #111827;">${heading}</h1>` +
    `<p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.5;">Enter the following code when prompted:</p>` +
    `<p style="margin: 0 0 24px 0; font-size: 40px; font-weight: bold; letter-spacing: 8px; color: #0b1e4b;">${escapeHtml(code)}</p>` +
    `<p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.5;">To protect your account, do not share this code.</p>` +
    `<p style="margin: 0 0 32px 0; font-size: 15px; line-height: 1.5;">The code expires in 10 minutes and can be used once.</p>` +
    `<p style="margin: 0 0 4px 0; font-size: 15px; font-weight: bold; color: #111827;">Didn't request this?</p>` +
    `<p style="margin: 0 0 32px 0; font-size: 15px; line-height: 1.5;">${escapeHtml(requestedFrom)} If you didn't make this request, you can safely ignore this email.</p>` +
    `<div style="border-top: 1px dashed #d1d5db; padding-top: 16px;">` +
    `<p style="margin: 0; font-size: 13px; color: #6b7280;">© ${new Date().getFullYear()} SupplySphere</p>` +
    `</div>` +
    `</div>` +
    `</div>`;

  return { subject, text, html, intro };
}

// Send a 6-digit verification code. Returns { ok: true } on success,
// { ok: false, reason: "email_not_configured" } when SMTP is not set
// up, or { ok: false, reason: "send_failed" } when the SMTP server
// rejects the message. Never throws into the request path.
async function sendOtpEmail(to, code, purpose, requestInfo) {
  const transport = getTransporter();
  if (!transport) {
    return { ok: false, reason: "email_not_configured" };
  }
  const mail = buildOtpEmail(code, purpose, requestInfo);
  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return { ok: true };
  } catch (err) {
    console.error("Failed to send OTP email:", err.message);
    return { ok: false, reason: "send_failed" };
  }
}

module.exports = { isEmailConfigured, sendOtpEmail, buildOtpEmail };
