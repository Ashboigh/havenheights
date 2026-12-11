# Phase 0: Foundations (about 3 weeks)

**Exit criteria:** staff can log in with 2FA on staging; CI runs lint, types, unit and integration tests; infrastructure is created by Terraform; seed data loads; ADR-P1 to P4 decided.

## Product and setup
- [ ] P0-01 (S) Resolve open questions 1, 6, 12, 14 from `docs/14`; start Paystack, Stripe, SMS sender ID and DPC applications. *AC: written status of each application.*
- P0-01 (blocked): business answers still pending (see `docs/14-open-questions.md` statuses for #1/#2/#6/#7/#8/#9/#10/#12/#14). No provider application statuses provided.
- [ ] P0-02 (S) Decide ADR-P1 (ORM/query layer), P2 (UUID v7), P3 (search), P4 (revenue recognition, with accountant). *AC: ADRs updated.*
- P0-02 (partial): ADR-P1/P2/P3 decided and recorded in `docs/13-decisions-adr.md`; P4 (revenue recognition) still needs accountant input.
- [ ] P0-03 (S) Brand, domain, email sending domain (SPF, DKIM, DMARC) configured. *AC: test email passes deliverability check.*
- P0-03 (blocked/partial): brand confirmed as `HavenHeightsApartments` and domain
  `havenheightsapartments.com` (2026-12-11). Sender `booking@havenheightsapartments.com`;
  owner controls DNS. SPF/DKIM/DMARC + deliverability test still required. Logo not
  available now; provider accounts and budget/team still needed.

## Repository and tooling
- [x] P0-10 (M) pnpm monorepo with `apps/api`, `apps/web`, `apps/staff`, `packages/db`, `packages/shared`, `packages/ui`, `infra`. *AC: `pnpm install && pnpm build` succeeds.*
- [x] P0-11 (S) TypeScript strict, ESLint with module-boundary rules, Prettier, commit hooks, conventional commits. *AC: lint fails on cross-module table access or forbidden imports.*
- [x] P0-12 (M) Docker Compose: Postgres 16, Redis, Mailhog, mock Paystack, mock SMS. *AC: `docker compose up` gives a working local stack.*
- [x] P0-13 (M) GitHub Actions: lint, typecheck, unit, integration (service containers), dependency and secret scans. *AC: required checks on `main`.*
- [x] P0-14 (M) Config module with validated env vars; `.env.example`. *AC: app refuses to boot with invalid config.*

## Database foundation
- [x] P0-20 (M) Migration tooling, base migration: extensions, tenants, companies, users, roles, role_assignments, sessions, audit_logs, outbox, idempotency_keys, settings. *AC: migrate up on empty DB; schema matches `docs/04`.*
- [x] P0-21 (M) RLS helper: apply tenant policy to tables, non-owner app role, `SET LOCAL app.tenant_id` per transaction. *AC: test proves tenant A cannot read tenant B rows.*
- [x] P0-22 (S) Seed script: one tenant, one company, roles from `docs/09`, admin user. *AC: `pnpm db:seed` is idempotent.*

## Platform services
- [x] P0-30 (M) Auth: signup/login for staff, Argon2id, JWT access and rotating refresh tokens, session revocation. *AC: refresh reuse detection revokes the session.*
- [x] P0-31 (M) Staff 2FA (TOTP) enrol and verify; recovery codes. *AC: staff cannot access API without 2FA when enforced.*
- [x] P0-32 (L) RBAC: roles, permissions strings, scoped assignments, `@RequirePermission` guard, property-scope filtering helper. *AC: permission tests for each seeded role.*
- [x] P0-33 (M) Audit service and decorator; outbox service and relay worker with BullMQ. *AC: state-changing test endpoint writes audit and outbox rows atomically.*
- [x] P0-34 (S) Idempotency interceptor using `idempotency_keys`. *AC: replay returns stored response; mismatched body returns 422.*
- [x] P0-35 (S) Error format, correlation IDs, structured logging, health endpoints. *AC: all errors match `docs/08` format.*
- P0-35: Global `HttpErrorFilter` returns docs/08 error envelope with `correlation_id`;
  `CorrelationIdMiddleware` propagates/sets `x-correlation-id`; structured JSON request/error logs.
  Added `/v1/health`, `/v1/health/live`, `/v1/health/ready` (DB readiness check).
- [x] P0-36 (S) Money and date utilities in `packages/shared` (minor units, rounding, half-open ranges, timezone helpers) with property-based tests. *AC: 100 percent coverage of utilities.*
- P0-36: `packages/shared` money (minor units, banker's rounding, allocation/format) and date
  utilities (ISO dates, half-open `[check_in, check_out)` ranges, timezone helpers). fast-check
  property tests added; utility coverage 100% (statements/branches/functions/lines).

## Frontend foundation
- [x] P0-40 (M) Design system in `packages/ui`: tokens, typography, buttons, forms, tables, modals, toasts, empty and loading states; light theme first. *AC: Storybook or equivalent catalogue.*
- P0-40: `packages/ui` exports light-theme tokens/styles (`styles.css`) and primitives
  (Button, typography, Field/Input/Select/Textarea/Checkbox, DataTable, Modal, Toasts,
  EmptyState/LoadingState/Skeleton). Staff app includes `/catalogue` as the equivalent catalogue.
- [x] P0-41 (M) Staff app shell: login with 2FA, role-aware navigation, property switcher, PWA manifest. *AC: Lighthouse PWA and accessibility checks pass.*
- P0-41: staff login + 2FA verify flow, role-aware nav (permissions from `/v1/auth/me`),
  property switcher UI (persisted), PWA manifest/icons + service worker, CORS config added.
  Lighthouse (headless Chrome) accessibility score 100 on `/login` and `/catalogue`; manifest +
  192/512 icons + SW verified. (Lighthouse PWA category removed in modern Lighthouse.)
- [ ] P0-42 (S) Guest site shell: layout, SEO basics, i18n scaffolding. *AC: deployed to staging.*
- P0-42 (in progress): locale-based guest shell (`/en`), header/footer layout, SEO metadata,
  `robots.txt` + `sitemap.xml` routes, and i18n message scaffold added. CI green; owner will
  deploy to Hostinger VPS (2026-12-11). Deployment instructions added in `docs/deploy-vps.md`.

## Infrastructure
- [ ] P0-50 (L) Terraform: VPC, subnets, security groups, RDS Postgres Multi-AZ (staging can be single), ElastiCache, S3, ALB, EC2 or ECS, Secrets Manager, KMS. *AC: staging created from scratch by `terraform apply`.*
- [ ] P0-51 (M) Cloudflare DNS, WAF rules, TLS, origin lockdown. *AC: direct-to-origin requests blocked.*
- [ ] P0-52 (M) Deploy pipeline to dev and staging with health-check rollback; migrations step. *AC: merge to `main` deploys to dev automatically.*
- [ ] P0-53 (S) Sentry, OpenTelemetry, uptime probes, baseline dashboards and alerts. *AC: forced error appears in Sentry with correlation ID.*

## Owner override (2026-12-11)
- Owner approved moving to Phase 1 before all Phase 0 exit criteria/ACs are complete.
- Deferred (to tackle later): P0-01, P0-02 (ADR-P4 final accountant sign-off), P0-03
  (SPF/DKIM/DMARC deliverability test), P0-42 staging deploy, P0-50–P0-53 real infra/proofs.
- Risk accepted by owner: staging/infra/observability/accounting-recognition are not fully
  evidenced yet; do not treat deferred ACs as done.

## Status notes
- P0-13: workflow is green on `main` (quality, unit, integration, security). Owner confirmed branch protection/required CI check enabled on 2026-12-11 (see `docs/p0-13-branch-protection.md`). This repo uses SHA-256 object format, so workflows must use `actions/checkout@v7` or newer.
- P0-20: `0001_base.sql` covers extensions and the tenancy/platform tables. The runner applies one transaction per migration, records SHA-256 checksums and takes an advisory lock, so edited or missing migrations fail closed. Integration tests create a throwaway database (the DB role needs `CREATEDB`). Prisma 7 uses the node-postgres adapter (ADR-014).
- P0-21: `pnpm db:bootstrap` creates `stayhub_app` (NOSUPERUSER, NOBYPASSRLS); migrations, bootstrap and seed use `MIGRATION_DATABASE_URL`. `0002_rls.sql` adds `app.current_tenant_id()`/`app.enable_tenant_rls()` and policies on every Phase 0 table (`audit_logs` is append-only); `withTenant()` sets `app.tenant_id` per transaction. Integration tests prove isolation for reads, inserts, updates and deletes.
- P0-22: `pnpm db:seed` creates the Stayhub tenant, company, 11 roles from docs/09 and an Argon2id-hashed Super Admin (`admin@stayhub.local`). Fixed ids and role upserts make reruns idempotent; the seed uses the owner connection and refuses production without `ALLOW_PRODUCTION_SEED=true`.
- P0-30: Staff signup/login issues 15-minute JWT access tokens and opaque rotating refresh tokens (SHA-256 hashed in sessions). Refresh reuse revokes the session; logout and DELETE /v1/auth/sessions/:id revoke too. Auth runs through the RLS-scoped DB client; integration tests cover login, rotation and reuse detection.
- P0-31: Staff TOTP enrol/confirm/verify endpoints issue encrypted secrets (AES-256-GCM) and single-use SHA-256 recovery codes. Migration 0003 stores confirmation and sessions.two_factor_verified_at; when AUTH_2FA_ENFORCE=true the JWT guard blocks protected API routes until the session is 2FA-verified (enrol/confirm/verify/me remain allowed).
- P0-32: RbacService resolves tenant role assignments (all/company/property scopes). @RequirePermission + PermissionsGuard enforce permissions and attach access; propertyScopeFor() returns all/company/property/none for filtering. Integration tests cover every seeded role.
- P0-33: AuditService.record and OutboxService.enqueue write in the caller's DB transaction; AuditAction decorator/interceptor records standalone audits. OutboxRelayService polls unpublished outbox rows and publishes to BullMQ (Redis) using the privileged outbox DB connection. Integration test proves a state-changing endpoint writes audit+outbox atomically and rolls back on failure.
- P0-34: @Idempotent() + IdempotencyInterceptor store responses in idempotency_keys (per tenant). Same key+body replays the stored response; different body returns 422 IDEMPOTENCY_MISMATCH; in-progress duplicates return 409.
