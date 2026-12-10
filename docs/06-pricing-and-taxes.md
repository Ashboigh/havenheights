# 06. Pricing, Taxes and Cancellation Policies

## Calculation order (QuoteService)
1. **Nightly rates:** for each night in `[check_in, check_out)`, take the highest-priority matching `rate_rules.period`; use `weekend_rate_minor` on Friday and Saturday nights if set; otherwise `units.base_rate_minor`.
2. **Stay rules:** enforce min/max nights, closed-to-arrival (check-in date), closed-to-departure (check-out date), guest capacity.
3. **Extra guests:** `(guests - included_guests) * extra_guest_fee * nights` when above included guests.
4. **Long-stay discount:** weekly or monthly percentage from settings or fee rules.
5. **Promo code:** validate dates, usage, min nights and unit scope; apply percent or fixed discount to the room subtotal; record code and amount.
6. **Fees:** cleaning (per stay), other fees by calc type; mark each as taxable or not.
7. **Taxes:** for each effective-dated tax rate applicable on the stay date, apply in `compound_order` to the taxable base. If a tax is `inclusive`, extract it from the price instead of adding.
8. **Rounding:** compute in minor units with banker's rounding per line, then total as the sum of rounded lines. Never round the total separately.
9. **Snapshot:** persist a JSON breakdown with every line, rule IDs and versions, currency and (if converted) the FX rate.

## Quote response shape
```json
{
  "currency": "GHS",
  "nights": 3,
  "lines": [
    {"type":"room","label":"3 nights","amount_minor":135000},
    {"type":"fee","label":"Cleaning","amount_minor":20000},
    {"type":"discount","label":"WELCOME10","amount_minor":-13500},
    {"type":"tax","label":"VAT","amount_minor":0}
  ],
  "subtotal_minor": 141500,
  "tax_minor": 0,
  "total_minor": 141500,
  "payment_schedule": [{"due":"now","amount_minor":141500}],
  "policy": {"id":"...","summary":"Free cancellation until 7 days before check-in"}
}
```
(Example amounts are illustrative only; tax lines depend on the tax tables loaded by finance.)

## Taxes: data, not code
`tax_rates` rows carry rate, order, applicability and effective dates. **Before production**, an accountant must confirm which VAT, tourism and other levies apply to short-stay accommodation, whether prices are shown tax-inclusive, and Ghana Revenue Authority invoicing requirements. Do not hard-code any rate.

## Payment schedule rules (settings)
- `full_at_booking` (default), or `deposit_pct` now with balance due `balance_days_before_checkin` days before arrival.
- Stays starting within the balance window are always charged in full.
- Optional damage deposit as a pre-authorisation (where supported) or a manual hold recorded on the folio.

## Cancellation policies
`cancellation_policies.rules` is an ordered list of `{hours_before_checkin, refund_pct}`; the first rule whose threshold is satisfied applies. Non-refundable fees (for example the cleaning fee or provider fees) are listed in `nonrefundable_fees`. Examples:
| Policy | Rule |
|---|---|
| Flexible | 100 percent refund until 24 h before check-in, then 0 |
| Moderate | 100 percent until 5 days before, 50 percent until 24 h before, then 0 |
| Strict | 50 percent until 14 days before, then 0 |
| Non-refundable | 0 percent at any time |
Refund = `refund_pct` of the refundable amount paid, minus non-refundable fees, never more than `paid_minor - refunded_minor`.

## Currency
Prices are stored in the unit currency. International guests may be shown estimated conversions (clearly labelled as estimates); charges occur in the currency the provider processes, with the FX rate stored on the booking. FX source and refresh frequency are an open question (`docs/14`).

## Required test cases
Leap day stays; stays crossing month and rate-period boundaries; weekend rules; extra guests; promo stacking and expiry; tax-on-tax ordering; inclusive taxes; rounding at 1 pesewa; policy boundaries exactly at the threshold hour in the property time zone.
