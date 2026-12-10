# 09. Security, Privacy and Compliance

## Identity and access
- Passwords hashed with Argon2id; staff 2FA (TOTP, WebAuthn later) mandatory; guests use OTP or password.
- JWT access token 15 minutes, rotating refresh tokens stored hashed, revocable sessions, device list, lockout and anomaly alerts.
- RBAC with scopes: `(user, role, scope)` where scope is all, company or property. Permission strings like `booking:create`, `booking:refund`, `rate:update`, `ledger:read`, `report:finance`, `user:manage`.
- Attribute rules: refund limit per role, discount cap per role, own-property scope.
- Maker-checker for refunds above limit, manual ledger adjustments, role changes, tax or rate table changes.

### Role matrix (initial)
| Role | Key permissions |
|---|---|
| Super Admin | all; few people; 2FA enforced |
| Finance Manager | ledger, invoices, refunds (high limit), reconciliation, tax reports, period close |
| Revenue Manager | rates, restrictions, promos, calendar read; no refunds or ledger |
| Property Manager | all operations for assigned properties, staff scheduling, refunds (low limit) |
| Front Desk | bookings, check-in/out, payments at desk, small discounts |
| Housekeeping Supervisor / Staff | tasks, inspections, issue reports |
| Maintenance | work orders, out-of-service requests |
| Auditor | read-only everything including audit logs |
| Guest | own profile and bookings |
| API Client | scoped key |

## Data protection
- TLS 1.2+ everywhere; HSTS; encryption at rest for database, backups and S3.
- Field-level encryption (AES-256-GCM with key from AWS KMS) for guest ID numbers and TOTP secrets.
- Secrets in AWS Secrets Manager, never in the repo or logs; rotation procedure documented.
- Logs must not contain card data, tokens, passwords or full ID numbers; PII masked.
- RLS on tenant tables; the API connects as `stayhub_app`, a non-owner role with `NOBYPASSRLS`; migrations and seeding run as the separate owner role (`MIGRATION_DATABASE_URL`).

## Application security
OWASP ASVS L2 as checklist: input validation (Zod), output encoding, CSRF protection for cookie sessions, strict CORS, secure headers (CSP), SSRF guard for iCal URLs (block private ranges, limit size and redirects), file upload validation and virus scan, dependency and secret scanning in CI, SAST, annual penetration test and one before launch, Cloudflare WAF and Turnstile on login, OTP and booking endpoints.

## Audit
Append-only `audit_logs` for every privileged action and state transition with actor, IP, before and after. Exports and report downloads logged. Retention at least 7 years for financial data (confirm legal requirement).

## Privacy (Ghana Data Protection Act, 2012, Act 843)
- Register as a data controller with the Data Protection Commission; keep registration current.
- Record lawful basis and consent per purpose (`guest_consents`): booking fulfilment, marketing, analytics.
- Collect only needed fields; ID capture only where legally or operationally required; mask by default; role-restricted.
- Data subject rights: access, correction, deletion (workflow in staff app; anonymise rather than delete where financial records must be kept).
- Retention schedule: guest ID images and numbers purged after the retention period (set with legal advice); inactive guest profiles anonymised.
- Breach procedure: detect, contain, assess, notify the Commission and affected people within required timelines (confirm with counsel), post-incident review.
- Cross-border transfers (cloud region, email/SMS providers, Stripe): document basis and processors; data processing agreements with each vendor.
- If EU or UK guests are served, run a GDPR assessment (representative, transfer mechanisms).
- Privacy policy and terms published; cookie consent on the guest site.

## Payment security
No card data stored; hosted checkout; webhook signature checks; provider keys in secrets; IP allow-listing for webhooks where the provider publishes ranges; separate keys per environment; PCI self-assessment (SAQ A) annually.

## Incident response
On-call rota, severity levels, runbooks (payment outage, double-charge, data leak, ledger imbalance), status page, post-incident review within 5 working days.
