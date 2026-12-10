# 05. Inventory and Booking Engine

## Principle
The database decides. Search may use caches; the booking write path always lets the `unit_blocks_no_overlap` exclusion constraint on `unit_blocks` be the final judge.

## Availability query (search)
```sql
SELECT u.*
FROM units u
WHERE u.status = 'active'
  AND u.max_guests >= $guests
  AND NOT EXISTS (
    SELECT 1 FROM unit_blocks b
    WHERE b.unit_id = u.id
      AND b.stay && daterange($check_in, $check_out, '[)')
      AND (b.kind <> 'hold' OR b.expires_at > now())
  );
```
Then filter by rate rules (min/max nights, closed-to-arrival on `check_in`, closed-to-departure on `check_out`) in the rates module and attach the starting price.

## Create booking (single transaction)
```
BEGIN;
  SET LOCAL app.tenant_id = ...;
  -- 1. free any expired holds that overlap this request
  DELETE FROM unit_blocks
   WHERE unit_id = $unit AND kind = 'hold' AND expires_at < now()
     AND stay && daterange($in,$out,'[)');
  -- 2. re-quote on the server (never trust client price); verify guest count and stay rules
  -- 3. insert booking (status PENDING_PAYMENT, price_snapshot, policy_snapshot)
  -- 4. insert hold block (kind='hold', expires_at = now() + hold_minutes)
  --    -> on exclusion_violation (SQLSTATE 23P01) return 409 DATES_UNAVAILABLE
  -- 5. insert outbox event booking.created and audit log
COMMIT;
```
For request-to-book units the booking starts `REQUESTED` and the block is a hold with a longer expiry (setting `request_hold_hours`) until staff accept.

## Confirm (webhook handler)
```
BEGIN;
  -- idempotency: INSERT webhook_events ... ON CONFLICT DO NOTHING; stop if already processed
  -- lock booking row: SELECT ... FROM bookings WHERE id=$1 FOR UPDATE
  -- if booking PENDING_PAYMENT and hold still exists -> UPDATE unit_blocks SET kind='booking', expires_at=NULL
  -- if hold expired and dates now taken -> mark payment 'needs_refund', create full refund, notify guest and staff
  -- record payment, update booking.paid_minor, status CONFIRMED, post ledger journal
  -- outbox events: booking.confirmed, payment.succeeded
COMMIT;
```

## Hold expiry
- BullMQ job every minute: `DELETE FROM unit_blocks WHERE kind='hold' AND expires_at < now() RETURNING booking_id`, then set those bookings to `EXPIRED` and void open payment intents.
- Defence in depth: step 1 of create-booking also removes overlapping expired holds, and search ignores expired holds.

## Modify stay
Quote the new price, then in one transaction: delete the old booking block, insert the new block (exclusion constraint decides), update booking and folio, create a payment intent or refund for the difference. If the insert fails, the transaction rolls back and the original dates remain.

## Cancel
Compute refund from `policy_snapshot` and `now()` relative to check-in at the property's time zone; delete the block; set `CANCELLED`; create refund (approval if above role limit); post reversing journal; notify.

## Manual blocks
Maintenance, owner-use and out-of-service periods are `unit_blocks` rows with the matching `kind`. Creating one that overlaps an existing booking fails; staff must first move or cancel the booking.

## Concurrency tests (must exist)
1. 200 parallel `create booking` calls for the same unit and dates: exactly one succeeds, 199 receive `409 DATES_UNAVAILABLE`.
2. Overlapping but not identical ranges (partial overlap, containing, contained) are rejected; back-to-back stays (check-out day equals next check-in day) are accepted.
3. Hold expiry racing with payment webhook: either the payment confirms the booking or it is refunded; never both a confirmed booking and a conflicting second booking.
4. Duplicate webhook delivery processes once.

## External calendars (later phase)
iCal import writes `kind='external'` blocks. If an imported event overlaps an existing booking, do not fail silently: create a conflict record and alert staff. Export publishes `booking` and `maintenance/owner` blocks per unit through a secret-token URL.
