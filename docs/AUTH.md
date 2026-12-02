# SupplySphere — Authentication (Step 15)

How buyers and suppliers sign in, verify their email, and reset a
password. All three sign-in methods issue the same JWT; the approval
gate is unchanged: a buyer account is `pending` until a supplier
approves it, and only then do wholesale prices and ordering unlock.

## Sign-in methods

| Method | Endpoint | Notes |
| --- | --- | --- |
| Email + password | `POST /api/auth/login` | bcrypt hash, JWT 7 days |
| Google Sign-In | `POST /api/auth/google` | GIS ID token, verified server-side; see `docs/GOOGLE_AUTH.md` |
| Email OTP | `POST /api/auth/send-otp`, `POST /api/auth/verify-otp`, `POST /api/auth/reset-password` | 6-digit code by email, 10 minutes, 5 attempts |

No SMS OTP is used anywhere: SMS costs money, and the project rule is
free / self-hosted only.

## Google Sign-In flow

1. The user clicks "Continue with Google" (Login or Register page).
2. Google Identity Services returns an ID token signed by Google.
3. The server verifies the token (signature, audience
   `GOOGLE_CLIENT_ID`, expiry) with `google-auth-library` and takes the
   Google id, name and verified email from the verified payload only.
4. Existing email: log in, link the Google id, mark the email verified.
   New email: the frontend collects business name + business type, then
   the server creates a buyer with status `pending` — never auto-approved.
5. Google-only accounts have `passwordHash: null` and cannot log in with
   a password until one is set via forgot-password.

Configuration: `GOOGLE_CLIENT_ID` (server) and
`VITE_GOOGLE_CLIENT_ID` (client) — the same OAuth client ID. No client
secret is used. Setup steps: `docs/GOOGLE_AUTH.md`.

## Email OTP flow

### Signup

1. Register page, step 1: business details (name, business name, email,
   password, phone, address, business type).
2. The frontend calls `POST /api/auth/send-otp` with
   `{ email, purpose: "signup" }`. The server emails a 6-digit code.
3. Register page, step 2: the user enters the code. The frontend calls
   `POST /api/auth/verify-otp` with `{ email, code, purpose: "signup" }`.
4. The frontend then calls `POST /api/auth/register`. The server checks
   the verified OTP record before creating the account, so the step
   cannot be skipped by calling the API directly. The code is deleted
   after the account is created.
5. The account is created `pending`, as before.

### Forgot password

1. `/forgot-password`, step 1: the account email.
2. Step 2: the 6-digit code (`purpose: "reset"`), verified the same way.
3. Step 3: a new password (8+ characters). The frontend calls
   `POST /api/auth/reset-password` with `{ email, code, newPassword }`.
   The code may be supplied here even if `verify-otp` was not called
   first — it is checked the same way — and it is deleted on success,
   so it cannot be reused. This also gives Google-only accounts a
   password, so they can then log in with email + password.

### OTP rules (server, `server/src/services/otp.js`)

- Code: 6 digits, from `crypto.randomInt`.
- Expiry: 10 minutes after creation.
- Storage: only the SHA-256 hash of the code is stored in the
  `otpcodes` collection (`codeHash`, `select: false`). A database leak
  does not reveal usable codes. The plain code exists only in memory
  and in the email.
- Attempts: at most 5 wrong guesses per code; the 5th wrong guess locks
  it and a new code must be requested.
- Rate limit: 1 code per minute per email per purpose (429 with
  `retryAfterSeconds` if requested sooner). The frontend also shows a
  60-second resend timer.
- Single use: a verified code is marked verified, then deleted by the
  route that consumes it (register / reset-password). Expired codes are
  removed by a MongoDB TTL index on `expiresAt`.

### OTP email template (server, `server/src/services/email.js`)

One clean template for both purposes, no images, no buttons, no
emoji, inline styles only:

- Subject carries the code first: `482915 is your reset password
  code` (reset) or `482915 is your verification code` (signup), so
  the code is visible in the inbox list.
- Body: `SupplySphere` brand line, heading (`Reset password code`
  / `Verification code`), "Enter the following code when prompted:",
  the code in large bold type, "To protect your account, do not
  share this code.", "The code expires in 10 minutes and can be used
  once.", then a "Didn't request this?" note with the request time
  (Pakistan time) and the request IP when the route knows it, a
  dashed divider, and `© <year> SupplySphere`.
- `POST /api/auth/send-otp` passes `req.ip` and the request time to
  the mail builder; no location is ever added (the server does not
  know it).

### Email (SMTP) configuration

Free SMTP, e.g. Gmail. Server `.env` (credentials only from env, never
hardcoded, never committed):

```text
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=<redacted>
SMTP_PASS=<redacted>
SMTP_FROM=SupplySphere <no-reply@ss.labthrust.com>
```

Gmail app password — what you must do (Muse cannot do this for you):

1. The Gmail account must have 2-Step Verification turned on
   (Google Account > Security > 2-Step Verification).
2. Google Account > Security > search "App passwords" (or go to
   https://myaccount.google.com/apppasswords).
3. App name: `SupplySphere`, create it, and copy the 16-character
   password Google shows (it is shown once).
4. Put that 16-character password in `SMTP_PASS` on the server. It is
   not your Gmail password, and it must never be pasted into chat or
   committed to the repo.
5. If you use a different SMTP provider, change `SMTP_HOST` /
   `SMTP_PORT` to that provider's values; port 465 uses implicit TLS,
   any other port uses STARTTLS.

Behaviour when email is not configured: the server starts normally.
`POST /api/auth/send-otp` answers 503 ("Email is not configured"), so
password reset is unavailable. Signup keeps working without an OTP
(local-development fallback): the Register page detects the 503 and
creates the account directly. In production, once `SMTP_USER` is set,
signup requires a verified OTP — the server enforces it.

## User model changes (Step 15)

`server/src/models/User.js`:

- `googleId` — Google account id (`sub` claim), null unless the account
  was created or linked via Google Sign-In.
- `emailVerified` — true after a verified Google token or a verified
  email OTP. Older password accounts have this false; it does not block
  login or approval.
- `passwordHash` — now nullable (was required). Google-only accounts
  have no password; password login rejects them with a message that
  points to Google Sign-In / forgot-password.

New model: `server/src/models/OtpCode.js` (`otpcodes` collection) —
`email`, `purpose` (`signup` / `reset`), `codeHash`, `expiresAt`,
`attempts`, `verified`, `verifiedAt`.

## API reference

| Endpoint | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/google` | `{ idToken, businessName?, businessType? }` | 200/201 `{ user, token, message }` | 400 `NEEDS_BUSINESS_DETAILS` (new user, details missing), 401 bad token, 503 Google not configured |
| `POST /api/auth/send-otp` | `{ email, purpose }` | 200 `{ message }` | 400 bad email/purpose, 404 reset for unknown email, 409 signup for existing email, 429 rate limited, 503 email not configured, 502 send failed |
| `POST /api/auth/verify-otp` | `{ email, code, purpose }` | 200 `{ message }` | 400 no code / expired / incorrect (attempts left), 429 locked after 5 attempts |
| `POST /api/auth/reset-password` | `{ email, code, newPassword }` | 200 `{ message }` | 400/404/429 as for verify-otp, 400 password under 8 characters |

## Files (Step 15)

Backend: `server/src/models/User.js` (edited), `server/src/models/OtpCode.js`,
`server/src/services/email.js`, `server/src/services/otp.js`,
`server/src/routes/auth.js` (edited), `server/package.json`
(`google-auth-library`, `nodemailer`), `server/.env.example`.

Frontend: `client/src/components/GoogleSignInButton.jsx`,
`client/src/components/OtpForm.jsx`, `client/src/pages/ForgotPassword.jsx`,
`client/src/pages/Login.jsx` (edited), `client/src/pages/Register.jsx`
(edited), `client/src/context/AuthContext.jsx` (edited),
`client/src/App.jsx` (route `/forgot-password`), `client/src/index.css`
(`.google-button-wrap`, `.auth-divider`, `.otp-input`),
`client/.env.example` (`VITE_GOOGLE_CLIENT_ID`).

Docs: `docs/AUTH.md` (this file), `docs/GOOGLE_AUTH.md`.

