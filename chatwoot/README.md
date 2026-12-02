# Chatwoot for SupplySphere (Step 11)

Self-hosted Chatwoot, free only: official production stack, Community
Edition image (`chatwoot/chatwoot:v4.20.3-ce`, MIT code only, no paid
plan, no paid API key, no licence). Sir's direction: "Selfhost using
docker, i did the same."

## What runs here

| Container | Image | Notes |
| --- | --- | --- |
| `chatwoot-rails` | `chatwoot/chatwoot:v4.20.3-ce` | Web app, `127.0.0.1:3000` only |
| `chatwoot-sidekiq` | same image | Background jobs |
| `chatwoot-postgres` | `pgvector/pgvector:pg16` | App database, no host port |
| `chatwoot-redis` | `redis:7-alpine` | Cache + queues, no host port |

This stack is separate from the SupplySphere stack
(`supplysphere-client/server/mongo/ollama`): its own compose file,
volumes and network. Nothing in the main stack is changed to run it.

## Public URL

- Live now: `https://chat.labthrust.com` (Nginx + Let's
  Encrypt, see `/etc/nginx/sites-available/chat.labthrust.com` on the VPS).
  The old `chat.140.245.226.173.nip.io` address is kept as a fallback.
- Canonical URL: `https://chat.labthrust.com`. It is ready in Nginx
  (`/etc/nginx/sites-available/chat.labthrust.com`) and needs only:
  1. Cloudflare A record: `chat` -> `140.245.226.173`, DNS only
     (grey cloud) while setting up SSL.
  2. `sudo certbot --nginx -d chat.labthrust.com`
  3. Change `FRONTEND_URL` in `chatwoot/.env` to
     `https://chat.labthrust.com`, change the widget `BASE_URL` in
     `client/index.html` and `CHATWOOT_URL` in the main `.env` to the
     same URL, rebuild the client and restart the Chatwoot stack:
     `docker compose -f docker-compose.chatwoot.yml up -d --force-recreate rails sidekiq`
     plus `docker compose up -d --build client` in `/opt/supplysphere`.
  4. The new URL is verified live (2026-12-02); the nip.io
     Nginx block is kept as a fallback.

## Accounts and inbox

- Admin account: `supplier@supplysphere.local` (administrator,
  Account 1). The password lives only on the VPS in
  `chatwoot/.admin-credentials` (chmod 600). Never commit it, never
  paste it in chat.
- Website inbox: "SupplySphere Website" (inbox 1, website
  `https://ss.labthrust.com`). The public website token is embedded
  in `client/index.html` (a website token is meant to be public; it
  only lets visitors open a chat, it is not an API key).

## How chat works

The custom chat widget (`client/src/components/ChatWidget.jsx`) is
the first responder: it calls `POST /api/ai/chat` (rule-based
answers, then Ollama). On human handover it shows a "Talk to a
supplier" button that opens the real Chatwoot widget
(`window.$chatwoot.toggle("open")`). The Chatwoot bubble itself is
hidden (`hideMessageBubble: true`), so visitors see one chat button.
Messages land in the "SupplySphere Website" inbox, where the supplier
replies as a human agent. `GET /api/ai/status` reports the live
`chatwootUrl`.

## Runbook (on the VPS, in `/opt/supplysphere/chatwoot`)

```bash
# First install (already done 2026-12-02; kept here for rebuilds)
docker compose -f docker-compose.chatwoot.yml pull
docker compose -f docker-compose.chatwoot.yml run --rm rails bundle exec rails db:chatwoot_prepare
docker compose -f docker-compose.chatwoot.yml up -d

# Status / logs
docker compose -f docker-compose.chatwoot.yml ps
docker compose -f docker-compose.chatwoot.yml logs -f rails
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/
```

Secrets live in `.env` next to the compose file on the VPS only
(chmod 600, gitignored). Copy `.env.example` to `.env` and generate
fresh values with `openssl rand -hex 64` (SECRET_KEY_BASE) and
`openssl rand -hex 24` (passwords) when rebuilding from scratch.
Never commit real secrets.
