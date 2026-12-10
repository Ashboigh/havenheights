# Business Inputs Questionnaire (Phase 0 blockers)

Fill this in and send it back (answers can be short). Items marked **BLOCKER** stop a Phase 0 task from being fully done.

## A. Brand and access (blocks P0-03)
1. **Brand name (BLOCKER):** Which name is final — `Stayhub` or `Haven Heights` (repo name) or something else?
2. **Domain:** What domain will be used for guest site/staff/API (e.g. `example.com`)?
3. **Email sender:** What "from" address should guests/staff see (e.g. `bookings@domain`)?
4. **Email provider/DNS:** Who manages DNS and which email provider should we use (SES/Resend/SendGrid/other)?
5. **Logo/design direction:** Do you have a logo, colors, or style reference? If not, should we use a simple placeholder brand for now?

## B. Properties and operations (blocks P0-01 / P0-50)
6. **Property/unit list (BLOCKER):** Please provide the first property list (can be spreadsheet/text):
   - property name, city/area, address (optional)
   - each unit name, type, max guests, bedrooms/bathrooms
   - base nightly rate + currency (GHS/USD)
   - photos (or folder/link)
7. **Cancellation policy (BLOCKER):** What is the default policy? (Flexible / Moderate / Strict / Non-refundable / custom)
8. **Deposit rules:** Is a deposit required? If yes, what % and when is balance due?
9. **Damage deposit:** Required? Amount? Refund timing?
10. **Booking mode:** Instant booking or request-to-book (per unit or same for all)?
11. **Check-in model (BLOCKER):** Staffed front desk, self check-in, lockbox/door code, or mixed?
12. **Staff structure (BLOCKER):** Who will use the system and what can they do (owner/manager/front desk/housekeeping/accountant)? Who can approve refunds and up to what amount?
13. **Existing records to migrate:** Are there existing bookings in WhatsApp/spreadsheets? Approx. how many and what format?

## C. Payments, messaging, and compliance (blocks P0-03 / Phase 2-3)
14. **Paystack (BLOCKER):** Do you already have a Paystack business account? Is it activated for GHS Mobile Money/cards?
15. **Stripe:** Do you need Stripe/international card payments now? Do you have an account?
16. **Currency:** Charge in GHS only, USD only, or show USD but charge GHS?
17. **SMS/WhatsApp (BLOCKER):** Which provider/sender ID do you want (Hubtel/other)? Do you need WhatsApp now or later?
18. **Taxes/levies:** Which taxes/levies apply to stays (VAT/NHIL/GETFund/tourism levy/other)? Prices tax-inclusive or exclusive? (Accountant confirmation needed before production.)
19. **Revenue recognition (BLOCKER for P0-02 P4):** When is revenue recognized (at check-in, check-out, or booking/payment)? Any accounting software/chart of accounts to align with?

## D. Deployment and admin access (blocks P0-13 / P0-42)
20. **Staging target (BLOCKER for P0-42):** Where should we deploy staging? (Vercel / Render / Fly.io / AWS / other)
21. **Staging access:** Who can create the project and provide deploy credentials/env vars?
22. **GitHub admin (BLOCKER for P0-13):** Who can enable `main` branch protection / required CI checks?
23. **Budget/team/decision maker:** Who makes final product decisions and what is the budget/team size for Phase 1?

## E. Nice-to-know (can be decided later)
24. Languages needed at launch (English only?).
25. Data retention period for guest ID / financial records (legal advice).
26. FX rate source.
27. Future combined listings (one big home made of several units)?
28. Channel manager vendor shortlist.

---
**Current implementation status (for context):** P0-41 staff shell is implemented and CI green (local Lighthouse accessibility 100; PWA manifest/icons/SW verified). P0-42 guest shell is implemented and CI green but not deployed to staging. P0-13 CI workflow is green but branch protection is not enabled in GitHub settings.
