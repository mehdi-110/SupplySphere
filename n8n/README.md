# SupplySphere — n8n (Step 19)

Self-hosted n8n workflow automation on the same VPS. See
`docs/N8N.md` for the full guide (DNS, first login, workflows,
testing) and `docs/BREVO.md` for the Brevo email setup.

## Files

| File | What it is |
| --- | --- |
| `docker-compose.n8n.yml` | n8n stack (`n8nio/n8n:1.120.4`, `127.0.0.1:5678`, own volume) |
| `.env.example` | Env template — copy to `.env` on the VPS only (chmod 600) |
| `nginx/n8n.labthrust.com.conf` | Nginx block (HTTP first; certbot adds HTTPS after DNS) |
| `workflows/order-confirmation.json` | Webhook → Brevo email → WhatsApp message |
| `workflows/payment-reminder.json` | Webhook → one Brevo email per buyer (due soon / overdue) |
| `workflows/low-stock-alert.json` | Webhook → one Brevo email to the supplier |

## Quick start (VPS)

```bash
cd /opt/supplysphere/n8n
# .env: N8N_ENCRYPTION_KEY (openssl rand -hex 32), BREVO_API_KEY, N8N_SHARED_SECRET
docker compose -f docker-compose.n8n.yml up -d
sudo cp nginx/n8n.labthrust.com.conf /etc/nginx/sites-available/n8n.labthrust.com
sudo ln -s /etc/nginx/sites-available/n8n.labthrust.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
# After the Cloudflare A record (n8n → 140.245.226.173, DNS only):
sudo certbot --nginx -d n8n.labthrust.com
```

Then open https://n8n.labthrust.com, create the owner account,
import the three workflows, and copy each Webhook node's
Production URL into the server `.env` as `N8N_WEBHOOK_ORDER_URL`,
`N8N_WEBHOOK_REMINDER_URL` and `N8N_WEBHOOK_STOCK_URL`.
