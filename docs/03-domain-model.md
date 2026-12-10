# 03. Domain Model

## Hierarchy
Tenant -> Company -> Property -> Unit. A company is a legal entity (tax numbers, bank accounts, currency). Today there is one tenant and one company; the structure stays so a second entity can be added.

## Core entities
| Entity | Key attributes |
|---|---|
| Property | name, address, city, lat/lng, timezone, check-in/out times, house rules, status |
| Unit | property, name, type, max guests, bedrooms, bathrooms, amenities, base rate, currency, booking mode (instant or request), status |
| Guest | name, email, phone, nationality, ID type and number (encrypted), preferences, consents, blacklist flag |
| Booking | reference, unit, primary guest, dates, guest counts, status, source, price snapshot, totals, policy snapshot |
| Folio | one per booking; charges and payments; balance |
| Payment / Refund | provider, reference, amount, currency, status |
| Journal / LedgerEntry | balanced debits and credits per currency |
| Block | unit, date range, kind (booking, hold, maintenance, owner, external) |
| HousekeepingTask / WorkOrder | unit, status, assignee, due time |

## Booking status machine
```
DRAFT -> PENDING_PAYMENT -> CONFIRMED -> CHECKED_IN -> CHECKED_OUT -> COMPLETED
              |                 |             |
           EXPIRED          CANCELLED       (no-show) NO_SHOW
REQUESTED (request-to-book) -> ACCEPTED -> PENDING_PAYMENT | DECLINED | LAPSED
Refund states are separate: NONE | PENDING | PARTIAL | FULL
```
Allowed transitions live in one table in code. Each transition requires a permission, checks preconditions, writes an audit event and an outbox event.

## Business rules
- BR-01 A stay is `[check_in, check_out)`: a guest checking out and another checking in on the same date is allowed.
- BR-02 Nights = check_out minus check_in; minimum 1.
- BR-03 Guest count must not exceed unit capacity; extra-guest fees apply above included guests.
- BR-04 A hold lasts 15 minutes (setting). Expiry releases dates.
- BR-05 Price and cancellation policy are snapshotted at booking time and never change retroactively.
- BR-06 Refund amount is computed from the policy snapshot and the cancellation timestamp in the property's time zone.
- BR-07 Instant-book units confirm on payment; request-to-book units require staff acceptance before payment is collected.
- BR-08 A booking cannot be checked in unless its balance is settled or a staff override with reason is recorded.
- BR-09 Check-out creates a housekeeping task due before the next arrival on that unit.
- BR-10 Closed business dates (after night audit) cannot receive new financial postings without finance approval.
- BR-11 Blacklisted guests cannot book online; staff see a warning on manual bookings.
- BR-12 Every refund above the role's limit requires a second approver.

## Glossary
ADR average daily rate; RevPAR revenue per available room-night; folio itemised account of a booking; hold temporary reservation pending payment; night audit end-of-day close; maker-checker two-person approval.
