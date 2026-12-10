# infra

Infrastructure as code, local stack and provider mocks.

## Local stack

`compose.yaml` at the repository root starts:

| Service | Port | Notes |
|---|---|---|
| PostgreSQL 16 | 5432 | user/password/db: `stayhub` |
| Redis 7 | 6379 | append-only persistence |
| Mailhog | 1025 (SMTP), 8025 (UI) | catches all outbound email |
| mock-paystack | 4000 | Paystack-shaped initialize/verify, `/checkout/:reference` |
| mock-sms | 4001 | accepts messages, `GET /messages` shows the outbox |

```bash
docker compose up -d
docker compose ps
docker compose down          # add -v to drop data volumes
```

`infra/mocks/*` are dependency-free Node servers used for local development and
integration tests. They do not talk to any real provider.

## Later

- Terraform for AWS (VPC, RDS, ElastiCache, S3, ALB, EC2/ECS, Secrets Manager,
  KMS) — P0-50.
- Cloudflare DNS, WAF and origin lockdown — P0-51.
