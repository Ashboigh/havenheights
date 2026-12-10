# 10. Infrastructure and DevOps

## Environments
| Env | Purpose | Data |
|---|---|---|
| local | Docker Compose: Postgres 16, Redis, Mailhog, mock Paystack and SMS | seed data |
| dev | Auto-deploy from `main`; integration testing | synthetic |
| staging | Production-like; provider sandboxes; release candidates; UAT | anonymised |
| production | Live | real |

## Phased hosting
**Phase A (launch, matches current skills):** AWS EC2 (2 app instances in different AZs) behind an Application Load Balancer, Nginx, PM2 or containers, RDS PostgreSQL Multi-AZ, ElastiCache Redis, S3, Cloudflare in front.
**Phase B (growth):** ECS Fargate or EKS, autoscaling, read replica for reporting, WAF rules tuned, second region for backups.
Infrastructure as code with Terraform; no manual console changes in production.

## Network
VPC with public subnets (load balancer only) and private subnets (app, database, cache). Origin accepts traffic only from Cloudflare ranges. Security groups least-privilege. Admin access through SSM Session Manager or a bastion with MFA, not open SSH.

## CI/CD (GitHub Actions)
1. Lint, typecheck, unit tests.
2. Integration tests with service containers (Postgres, Redis), including the concurrency suite.
3. Dependency audit, secret scan, SAST, container scan.
4. Build images, push to registry.
5. Deploy to dev automatically; staging on release branch; production on approved tag with blue-green or rolling update and automatic rollback on failed health check.
6. Database migrations run as a separate step before app rollout; backward-compatible (expand, migrate, contract).

## Observability
- Logs: JSON with correlation ID to CloudWatch or Loki.
- Metrics: bookings per minute, booking failures, payment success rate, webhook lag, hold expiries, queue depth and age, channel sync lag, ledger imbalance count, DB replication lag.
- Traces: OpenTelemetry. Errors: Sentry. Uptime: external probes for guest site, API health and webhook endpoint.
- Alerts (page): booking failure rate above threshold, payment success drop, webhook backlog, ledger imbalance, replica lag, disk and memory, queue stuck.
- Dashboards: guest funnel, finance health, operations, infrastructure.

## Backup and disaster recovery
- RDS automated backups with point-in-time recovery (RPO about 5 minutes); daily snapshot copied to a second region.
- S3 versioning and cross-region replication for photos and documents.
- Quarterly restore test and an annual failover drill; target RTO 1 hour.
- Degraded modes: payment provider down means staff record manual payments; channel down means queue updates and alert; Redis down means bypass cache and rely on the database.

## Capacity and cost notes
Start small (2 x t3.medium or equivalent, db.t3/m5 class); load test before launch and before campaigns; autoscale on CPU and queue depth. Review monthly cost.

## Runbooks to write
Deploy and rollback; restore from backup; rotate secrets; payment provider outage; webhook backlog; ledger imbalance; stuck holds; mass cancellation; onboarding a new property; month-end close.
