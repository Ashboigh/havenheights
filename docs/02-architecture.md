# 02. Architecture

## Style
Modular monolith: one deployable NestJS backend with hard module boundaries, a Next.js guest site and a Next.js staff app (PWA). Extract services later only for scaling, team or isolation reasons (likely candidates: Channels, Communications, Reporting, Search).

## Logical view
```
Guest web (Next.js)   Staff PWA (Next.js)   Partner/API clients
            \               |                 /
             Cloudflare (WAF, CDN, bot protection)
                           |
                    Load balancer
                           |
        NestJS API (stateless, 2+ instances)
   Identity | Organisation | Inventory | Rates | Reservations
   Payments | Finance | Operations | CRM | Comms | Channels | Reporting | Platform
        |                 |                    |
  PostgreSQL primary   Redis (cache,      S3 (photos, documents)
  + read replica       locks, queues)
        |
  Outbox relay -> BullMQ workers -> email, SMS/WhatsApp, iCal sync, ETL, reports
        |
  Observability: logs, metrics, traces, alerts
```

## Modules and ownership
| Module | Owns tables | Exposes |
|---|---|---|
| identity | users, roles, role_assignments, sessions, api_keys | AuthService, PermissionService |
| organisation | tenants, companies, properties, units, unit_photos, amenities | PropertyService |
| inventory | unit_blocks, inventory_events | AvailabilityService, HoldService |
| rates | rate_plans, rate_rules, taxes, fees, promo_codes, cancellation_policies | QuoteService |
| reservations | bookings, booking_guests, folios, folio_items | BookingService |
| payments | payment_intents, payments, refunds, disputes, webhook_events | PaymentService, ProviderAdapter |
| finance | ledger_accounts, ledger_entries, invoices, settlements | LedgerService, InvoiceService |
| operations | housekeeping_tasks, work_orders, night_audits, stock_items | TaskService |
| crm | guests, guest_consents, reviews, messages | GuestService |
| comms | templates, outbound_messages | NotificationService |
| channels | channel_connections, channel_mappings, sync_logs, ical_feeds | ChannelService |
| reporting | kpi_daily, report_definitions, report_runs | ReportService |
| platform | audit_logs, outbox, settings, files, feature_flags, idempotency_keys | AuditService, OutboxService |

Rule: a module never reads or writes another module's tables. It calls the exported service, or consumes an outbox event.

## Request flow: book and pay
1. `POST /v1/bookings/quote` (stateless, no inventory change).
2. `POST /v1/bookings` in one transaction: re-validate availability, insert booking `PENDING_PAYMENT`, insert hold in `unit_blocks`, write outbox event.
3. `POST /v1/payments/initiate`: create `payment_intent` with idempotency key, return hosted checkout URL or MoMo prompt reference.
4. Provider calls `POST /v1/webhooks/paystack` (signature verified, idempotent): payment recorded, booking `CONFIRMED`, hold converted to booking block, ledger journal posted, notifications queued.
5. Expiry job releases holds past `expires_at`; late payments trigger automatic refund if dates were lost.

## Background jobs (BullMQ)
| Queue | Jobs |
|---|---|
| holds | expire holds (every minute) |
| outbox | relay events (continuous) |
| notifications | email, SMS, WhatsApp, with retry and fallback |
| payments | status polling for pending MoMo, settlement import, reconciliation |
| channels | iCal import (10 to 15 min), outbound sync |
| operations | night audit, task creation, reminders |
| reporting | KPI snapshots, scheduled reports |

## Caching
- Availability projection and search results in Redis, short TTL, invalidated by outbox events.
- Never trust the cache for the final booking decision; the database constraint decides.

## Repository layout
```
/
  apps/api            NestJS application (modules under src/modules/*)
  apps/web            Guest Next.js site
  apps/staff          Staff Next.js PWA
  packages/db         Migrations, seed, query helpers, types
  packages/shared     Zod schemas, DTOs, money and date utilities, enums
  packages/ui         Shared design system components
  infra/              Terraform, docker, nginx, scripts
  docs/  tasks/       This documentation pack
```

## Cross-cutting
- **Auth:** short-lived JWT access token plus rotating refresh token; staff 2FA; permission check on every route via guard.
- **Tenancy:** request middleware sets `SET LOCAL app.tenant_id` inside the transaction; RLS policies enforce it.
- **Observability:** JSON logs with `correlation_id`, OpenTelemetry traces, Sentry, metrics on bookings per minute, payment success, hold expiries, queue depth, ledger imbalance.
- **Config:** environment variables validated at boot; secrets in AWS Secrets Manager.
