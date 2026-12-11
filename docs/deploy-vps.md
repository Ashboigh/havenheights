# VPS deployment instructions (Hostinger, owner-managed)

Target: Hostinger VPS (Ubuntu 22.04/24.04), owner deploys manually.
Domains (confirmed 2026-12-11): `havenheightsapartments.com` (guest),
`staff.havenheightsapartments.com` (staff), `api.havenheightsapartments.com` (API).
Sender: `booking@havenheightsapartments.com`.

## 1) Server prerequisites
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ca-certificates nginx certbot python3-certbot-nginx
# Install Docker + Compose plugin (official Docker repo recommended)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# Node/pnpm only needed if building outside Docker
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
corepack enable && corepack prepare pnpm@12.29.0 --activate
```

## 2) App layout
```bash
sudo mkdir -p /opt/havenheights && sudo chown $USER:$USER /opt/havenheights
cd /opt/havenheights
git clone https://github.com/Ashboigh/havenheights.git .
cp .env.example .env
```

## 3) Environment (.env) - GENERATED DEFAULTS (change before real use)
```env
NODE_ENV=production
PORT=3001

# Postgres/Redis (use strong values in production)
DATABASE_URL=postgresql://stayhub:m4dsZ7noEPZD23tL_bfs841R@postgres:5432/stayhub
MIGRATION_DATABASE_URL=postgresql://stayhub:m4dsZ7noEPZD23tL_bfs841R@postgres:5432/stayhub
REDIS_URL=redis://:HPNmnZbAau6ocM8xMXpKNyRv@redis:6379

SMTP_HOST=smtp.hostinger.com
SMTP_PORT=587
SMTP_FROM=booking@havenheightsapartments.com

PAYSTACK_BASE_URL=https://api.paystack.co
PAYSTACK_SECRET_KEY=replace_me
SMS_BASE_URL=https://sms-provider.example
SMS_SENDER_ID=HavenHeight

JWT_SECRET=Jr0UyIUd+Gzi49i+hZDAQavzFSpreE2ZYcW0UiPdAk0=ghGlrDbAqDd8ZCuyJBvA/o8iWBL7NnLgYhwY/f7mSkg=
JWT_ISSUER=havenheights
JWT_AUDIENCE=havenheights-api
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_SECONDS=2592000
AUTH_SIGNUP_ENABLED=false
AUTH_2FA_ENFORCE=true

DATA_ENCRYPTION_KEY=TtpeeDImGSx3smr/IKi3aDSOHzyWp1ICE0GiRfN39C8=
OUTBOX_DATABASE_URL=postgresql://stayhub:m4dsZ7noEPZD23tL_bfs841R@postgres:5432/stayhub
OUTBOX_ENABLED=true
OUTBOX_POLL_MS=1000
CORS_ORIGINS=https://staff.havenheightsapartments.com,https://havenheightsapartments.com

SENTRY_DSN=
OTEL_EXPORTER_OTLP_ENDPOINT=
NEXT_PUBLIC_API_URL=https://api.havenheightsapartments.com/v1
NEXT_PUBLIC_SITE_URL=https://havenheightsapartments.com
```

## 4) Production Docker Compose
Use `docker-compose.prod.yml` (included in repo). Set required env vars:
```bash
export POSTGRES_PASSWORD='m4dsZ7noEPZD23tL_bfs841R'
export REDIS_PASSWORD='HPNmnZbAau6ocM8xMXpKNyRv'
```

## 5) Build/start
```bash
docker compose -f docker-compose.prod.yml up -d --build
# run migrations (owner/migration URL)
docker compose -f docker-compose.prod.yml exec api node -e "console.log('run pnpm db:migrate from build context or add migrate job')"
```
Recommended: run `pnpm db:migrate` from CI/build image before starting API.

## 6) Nginx reverse proxy (TLS via Certbot)
Proxy `havenheightsapartments.com` -> `127.0.0.1:3000`, `staff...` -> `127.0.0.1:3002`,
`api...` -> `127.0.0.1:3001`. Then:
```bash
sudo certbot --nginx -d havenheightsapartments.com -d www.havenheightsapartments.com -d staff.havenheightsapartments.com -d api.havenheightsapartments.com
```

## 7) DNS / email (P0-03, owner action)
- A/AAAA records for apex/www/staff/api to VPS IP.
- SPF/DKIM/DMARC for `havenheightsapartments.com` per SMTP provider.
- Verify deliverability for `booking@havenheightsapartments.com`.

## 8) Notes
- Change all generated secrets/passwords before real traffic.
- Keep `.env` off git; use VPS secrets management.
- P0-50 Terraform/AWS remains optional; this is the VPS path requested.
