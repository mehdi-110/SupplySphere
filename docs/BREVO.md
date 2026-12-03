# SupplySphere — Brevo Email (Step 19)

Brevo (formerly Sendinblue) sends the project's email — OTP codes,
order confirmations, invoices and payment reminders — through its
SMTP relay. It replaces Gmail SMTP as the first provider; Gmail
stays as the fallback, so nothing breaks if Brevo is not set up.

## Why Brevo

- Free plan: **300 emails per day**, no credit card.
- A real transactional-email service: better deliverability than a
  personal Gmail, and no Gmail app-password hassle.
- The teacher (Sir Rana Ajmal) asked for Brevo in the project.

## What Brevo sends

| Mail | Sent by |
| --- | --- |
| OTP codes (signup / password reset) | Server, `server/src/services/email.js` (SMTP relay) |
| Order confirmation | n8n workflow 1 (Brevo API) — see `docs/N8N.md` |
| Payment reminders | n8n workflow 2 (Brevo API) |
| Low-stock alert | n8n workflow 3 (Brevo API) |

## Setup (user only — Muse cannot create the account)

1. Go to https://www.brevo.com and sign up (free plan).
2. Verify the sender email: Brevo > **Senders & IP** > add
   `no-reply@ss.labthrust.com` (or the Gmail you already use,
   `spheresupply1@gmail.com`) and confirm it from the inbox.
   Brevo only sends from verified senders.
3. Create the **SMTP key**: Brevo > **Settings > SMTP & API >
   SMTP keys** > **Generate a new SMTP key**. Copy the key — it is
   shown once. This is the SMTP key, **not** the API key.
4. Create the **API key** (for the n8n workflows): Brevo >
   **Settings > SMTP & API > API keys** > **Generate a new API key**.
   Copy it — also shown once.
5. Put them in the server `.env` on the VPS (`/opt/supplysphere/.env`):

```text
BREVO_SMTP_USER=<your Brevo login email>
BREVO_SMTP_KEY=<the SMTP key from step 3>
```

6. Put the API key in the n8n `.env` on the VPS
   (`/opt/supplysphere/n8n/.env`):

```text
BREVO_API_KEY=<the API key from step 4>
```

7. Restart the server so it picks up the new env (a plain
   `docker compose restart server` does **not** pick up `.env`
   changes — recreate it with `docker compose up -d server`).
   Restart n8n the same way after changing its `.env`.

## How the server picks a provider

`server/src/services/email.js`, `getEmailProvider()`:

- `brevo` — when `BREVO_SMTP_USER` **and** `BREVO_SMTP_KEY` are set.
  Transport: `smtp-relay.brevo.com:587`, STARTTLS.
- `gmail` — otherwise, when `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS`
  are set (the Step 15 Gmail SMTP on spheresupply1@gmail.com).
- `none` — when neither is set. OTP routes answer 503, as before.

`GET /api/ai/status` reports the active provider as
`email.provider` (`"brevo"`, `"gmail"` or `"none"`).

## Test it

1. Set the Brevo env vars and recreate the server container.
2. `GET /api/ai/status` — `email.provider` should be `"brevo"`.
3. `POST /api/auth/send-otp` with `{ "email": "<your email>",
   "purpose": "signup" }` — expect 200 and the code in your inbox,
   sent through Brevo.
4. Remove the Brevo vars and the server falls back to Gmail
   automatically (no code change).

## Limits and notes

- Free plan: 300 emails/day. OTP + order + reminder mail for a
  demo project stays well under that.
- Brevo SMTP and Brevo API use **different keys**. Do not swap them:
  the SMTP key goes in the server `.env`, the API key in n8n.
- Never commit either key. Both live in `.env` files on the VPS
  only (chmod 600).
