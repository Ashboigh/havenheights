# 08. API Specification

Base path `/v1`. JSON. Auth: `Authorization: Bearer <jwt>` (staff/guest) or `X-API-Key` (integrations). OpenAPI is generated from code and published at `/v1/docs`.

## Conventions
- **Idempotency:** `Idempotency-Key` header required on `POST /bookings`, `/payments/initiate`, `/refunds`, `/admin/bookings`. Same key and body returns the stored response for 24 h; same key with a different body returns `422 IDEMPOTENCY_MISMATCH`.
- **Errors:** `{"error":{"code":"DATES_UNAVAILABLE","message":"...","details":{},"correlation_id":"..."}}`.
- **Pagination:** cursor based: `?limit=50&cursor=...` returns `{data:[], next_cursor}`.
- **Concurrency control:** updates use `If-Match: <version>`; mismatch returns `412`.
- **Money:** integer minor units plus `currency`. **Dates:** `YYYY-MM-DD` for stay dates, ISO 8601 UTC for timestamps.
- **Rate limits:** per IP, user and key; `429` with `Retry-After`. Stricter on login, OTP and booking endpoints.
- **Webhooks out:** HMAC-SHA256 signature header, timestamp, retries with backoff, delivery log, manual replay.

## Common error codes
`VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, DATES_UNAVAILABLE, STAY_RULE_VIOLATION, CAPACITY_EXCEEDED, PROMO_INVALID, PAYMENT_FAILED, PAYMENT_AMOUNT_MISMATCH, BOOKING_STATE_INVALID, REFUND_EXCEEDS_PAID, APPROVAL_REQUIRED, IDEMPOTENCY_MISMATCH, RATE_LIMITED, CONFLICT_VERSION`.

## Public (guest) endpoints
| Method | Path | Purpose |
|---|---|---|
| GET | /units/search?check_in&check_out&guests&city&min_price&max_price&bedrooms | Available units with starting price |
| GET | /units/{id} | Unit detail, photos, amenities, rules, policy summary |
| GET | /units/{id}/calendar?from&to | Per-night availability and price |
| POST | /bookings/quote | Server-side price breakdown |
| POST | /bookings | Create booking and hold |
| POST | /payments/initiate | Create payment intent, returns checkout data |
| GET | /bookings/{ref}?token= | Guest view of a booking (token or login) |
| POST | /bookings/{ref}/cancel | Cancel with computed refund preview via `?preview=true` |
| POST | /bookings/{ref}/modify | Change dates; returns price difference |
| POST | /auth/otp/request, /auth/otp/verify | Phone or email OTP login |
| POST | /reviews | Review after stay |
| POST | /webhooks/paystack, /webhooks/stripe | Provider webhooks (signature verified) |
| GET | /ical/{unitToken}.ics | Calendar export |

## Staff endpoints (`/admin/...`, permission checked per route)
| Area | Endpoints |
|---|---|
| Properties and units | CRUD `/admin/properties`, `/admin/units`, photo upload, status changes |
| Rates | CRUD `/admin/units/{id}/rate-rules`, `/admin/fees`, `/admin/tax-rates`, `/admin/promo-codes`, `/admin/cancellation-policies` |
| Calendar | GET `/admin/calendar?property_id&from&to`; POST `/admin/blocks`; DELETE `/admin/blocks/{id}` |
| Bookings | GET/POST `/admin/bookings`; PATCH; POST `/{id}/accept`, `/decline`, `/check-in`, `/check-out`, `/cancel`, `/no-show`, `/move` |
| Folio | GET `/admin/bookings/{id}/folio`; POST `/charges`; POST `/payments` (offline) |
| Refunds | POST `/admin/refunds`; POST `/admin/refunds/{id}/approve` |
| Guests | search, merge duplicates, blacklist, consent log, export, erase |
| Operations | `/admin/housekeeping/tasks`, `/admin/work-orders`, `/admin/night-audit/run` |
| Finance | `/admin/ledger/journals`, `/admin/invoices`, `/admin/reconciliation/exceptions`, `/admin/settlements` |
| Reports | `/admin/reports/{daily-flash|occupancy|revenue|tax|aged-receivables}`, export CSV/XLSX |
| Users and roles | `/admin/users`, `/admin/roles`, `/admin/role-assignments` |
| Platform | `/admin/settings`, `/admin/templates`, `/admin/audit-logs`, `/admin/integrations/ical` |

## Example: create booking
Request
```http
POST /v1/bookings
Idempotency-Key: 7c1f...
{"unit_id":"...","check_in":"2027-01-10","check_out":"2027-01-13","adults":2,"children":0,
 "guest":{"full_name":"A. Mensah","email":"a@example.com","phone":"+233..."},
 "promo_code":"WELCOME10","expected_total_minor":141500}
```
`expected_total_minor` lets the server reject if the price changed since the quote (`409 PRICE_CHANGED` with the new quote).

Response `201`
```json
{"reference":"STY-8K2M4Q","status":"PENDING_PAYMENT","hold_expires_at":"2027-01-... ","total_minor":141500,"currency":"GHS"}
```
