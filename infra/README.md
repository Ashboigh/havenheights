# Infrastructure scaffold (P0-50..P0-53)

This directory contains **scaffolding only**. The Phase 0 ACs requiring real cloud
apply/deploy/alerts are not met until credentials and environments are configured.

## Terraform (P0-50)
- `terraform/envs/staging` - staging environment entrypoint.
- `terraform/modules/network` - VPC, subnets, security groups.
- `terraform/modules/data` - RDS Postgres, ElastiCache Redis, S3, Secrets Manager, KMS.
- `terraform/modules/app` - ALB + target group (ECS/EC2 service wiring TODO).

## P0-51 Cloudflare
TODO: DNS/WAF/TLS/origin lockdown (requires Cloudflare zone + origin credentials).

## P0-52 Deploy
`.github/workflows/deploy.yml` is a manual scaffold; enable merge-to-main deploy and
health-check rollback after staging target exists.

## P0-53 Observability
TODO: Sentry DSN, OpenTelemetry exporter, uptime probes, dashboards/alerts.
