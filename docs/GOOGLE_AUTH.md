# SupplySphere — Google Sign-In setup

Step 15 adds "Continue with Google" on the Login and Register pages.
It is free: Google Sign-In (Google Identity Services) has no paid plan
and no usage charge for this use. The code is already in the repo; what
remains is configuration that only the Google Cloud project owner can
do — Muse cannot create a Google Cloud project or OAuth client for you.

## What the code does

- Frontend: Google Identity Services (GIS) renders Google's own button
  (`client/src/components/GoogleSignInButton.jsx`). No extra npm package.
  The button returns a short-lived ID token signed by Google.
- Backend: `POST /api/auth/google` verifies that token with
  `google-auth-library` (`OAuth2Client.verifyIdToken`), checking the
  signature, the audience (`GOOGLE_CLIENT_ID`) and the expiry. Only the
  verified payload (Google id, name, verified email) is trusted — a
  client-sent email alone is never accepted.
- Existing account (same email): signed in, and the Google id is linked
  to the account. Role and approval status are never changed by Google
  Sign-In; a supplier can sign in this way too.
- New account: created as a buyer with status `pending`, exactly like a
  normal registration. Google Sign-In never auto-approves — the supplier
  still approves the business account before wholesale prices and
  ordering unlock. The frontend collects the business name and business
  type first, because Google does not provide them.
- Google-only accounts have no password (`passwordHash` is null). They
  cannot log in with email + password until a password is set via the
  forgot-password (email OTP) flow.

## What you must do in Google Cloud

Do these steps once, in the Google Cloud account that owns the project.
There is no charge for any of them.

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and
   create a project (or open the existing one), e.g. "SupplySphere".
2. Left menu: **APIs & Services > OAuth consent screen**.
   - User type: **External**.
   - App name: `SupplySphere`, user support email: your email, developer
     contact email: your email. Save.
   - No scopes need to be added: the app only needs the default
     `openid`, `email` and `profile` scopes, which Google includes.
   - If the app stays in **Testing** mode, only the Google accounts you
     add under **Audience > Test users** can sign in. Add the buyer and
     supplier test accounts there, or click **Publish app** to let any
     Google account sign in.
3. Left menu: **APIs & Services > Credentials > Create Credentials >
   OAuth client ID**.
   - Application type: **Web application**.
   - Name: `SupplySphere Web`.
   - **Authorized JavaScript origins** — add both lines:
     - `https://ss.labthrust.com`
     - `http://localhost:5173` (local development only; remove it if you
       do not want local sign-in)
   - **Authorized redirect URIs** — add:
     - `https://ss.labthrust.com`
     - (Local development: `http://localhost:5173`)
   - Note: this app uses the GIS ID-token flow, which needs the origins
     above. The redirect URIs are listed because Google asks for them on
     a Web client; no server-side code exchange happens, so the client
     secret is not used anywhere.
4. Copy the **Client ID** from the client you just created. It looks
   like `123456789012-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com`.

## Environment variables

| Variable | Where | Value |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Server `.env` (VPS `/opt/supplysphere/server/.env`) | The Client ID from step 4 |
| `VITE_GOOGLE_CLIENT_ID` | Client `.env` (VPS client build env) | The same Client ID |

The Client ID is public by design — it is sent to Google in the
browser — so it is safe to put in the client build. There is no
`GOOGLE_CLIENT_SECRET` variable: the ID-token flow does not use a
client secret, and no secret is stored anywhere in the repo. Never
paste the client secret into any `.env` file for this app.

If `GOOGLE_CLIENT_ID` is not set on the server, `POST /api/auth/google`
answers 503 and the pages keep working with email + password. If
`VITE_GOOGLE_CLIENT_ID` is not set, the Google button is hidden and
the pages keep working with email + password.

## After configuring

1. Restart/redeploy the server and rebuild the client so the new env
   vars take effect (redeploy needs your go-ahead; see the Step 15
   report).
2. Open https://ss.labthrust.com/login, click "Continue with Google",
   and sign in with a test Google account.
3. A new Google account appears in the supplier Buyers list as
   `pending`. Approve it there, then sign in again and confirm the
   catalogue shows wholesale prices.

## Troubleshooting

- "Google Sign-In is not configured" — `GOOGLE_CLIENT_ID` is missing on
  the server.
- Google popup says the origin is not allowed — the exact origin
  (including `https://` and no trailing slash) is missing from
  Authorized JavaScript origins in Google Cloud. Add it and wait a few
  minutes.
- "This app isn't verified" — normal for a new OAuth client in Testing
  mode. Add the account under Test users, or publish the app.
- Google sign-in works locally but not on the live site (or vice versa)
  — the origin of the page you are on is not in Authorized JavaScript
  origins.
