# Phase 5: Hardening and Launch (about 4 weeks)

> Progress (2026-12-12): no code-complete implementation; operational/security/legal/provider tasks remain. See docs/checklists/p5-launch.md for P5 scaffold.

**Exit criteria:** penetration test findings (critical and high) fixed; load and failover tests pass; staff trained; all 20+ properties migrated in waves with hypercare complete.

## Security and compliance
- [ ] P5-01 (L) Penetration test by an external party; fix critical and high findings; retest.
- [ ] P5-02 (M) OWASP ASVS L2 checklist review; secrets rotation drill; access review.
- [ ] P5-03 (M) Data Protection Commission registration confirmed; privacy policy, terms, cookie consent live; processor agreements signed; breach procedure rehearsed. 
- [ ] P5-04 (S) Retention jobs for ID data and inactive profiles per legal advice.

## Performance and resilience
- [ ] P5-10 (M) k6 load tests: search, booking, webhook bursts (20 booking requests per second); fix bottlenecks. *NFR-01.*
- [ ] P5-11 (M) Failover and restore drill: RDS restore to a point in time, region snapshot restore; measure RPO and RTO. *NFR-03.*
- [ ] P5-12 (S) Chaos checks: provider outage, Redis down, queue stalls; degraded modes verified.
- [ ] P5-13 (M) Production observability review: dashboards, alert thresholds, on-call rota, runbooks complete (`docs/10`).

## Release and rollout
- [ ] P5-20 (M) Production environment from Terraform; go-live checklist; rollback rehearsed.
- [ ] P5-21 (M) Paystack and Stripe live keys, live small-value payment and refund test, settlement verified.
- [ ] P5-22 (M) Training sessions per role; quick-reference guides; support channel.
- [ ] P5-23 (L) Rollout waves (about 5 properties per week) with data migration, reconciliation and daily check-in; hypercare for two weeks after the last wave.
- [ ] P5-24 (S) Legacy process frozen to read-only; decommission plan after one quarter.
