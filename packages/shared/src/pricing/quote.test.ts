import { describe, expect, it } from 'vitest';

import { quoteStay } from './quote';

describe('quoteStay', () => {
  it('prices nightly rates, weekend rate, fees, discount, and exclusive tax', () => {
    const quote = quoteStay({
      unitId: 'u1',
      currency: 'GHS',
      checkIn: '2026-03-05', // Thu
      checkOut: '2026-03-08', // Sun (3 nights: Thu,Fri,Sat)
      adults: 3,
      children: 0,
      baseRateMinor: 10000,
      includedGuests: 2,
      extraGuestFeeMinor: 2000,
      rateRules: [
        {
          id: 'r1',
          start: '2026-03-01',
          end: '2026-04-01',
          nightlyRateMinor: 10000,
          weekendRateMinor: 15000,
          priority: 1,
        },
      ],
      fees: [
        {
          id: 'f1',
          name: 'Cleaning',
          calc: 'per_stay',
          amountMinor: 5000,
          taxable: true,
          active: true,
        },
      ],
      taxes: [
        {
          id: 't1',
          name: 'VAT',
          percent: 15,
          appliesTo: 'room_fee_taxable',
          compoundOrder: 1,
          start: '2026-01-01',
          end: '2027-01-01',
          inclusive: false,
        },
      ],
      promo: { code: 'WELCOME10', kind: 'percent', value: 10, active: true, usedCount: 0 },
    });

    // nights: 10000 (Thu) + 15000 (Fri) + 15000 (Sat) = 40000
    // extra guest: 1 * 2000 * 3 = 6000
    // cleaning 5000
    // discount 10% of room 40000 = -4000
    // taxable base = 40000 + 6000 - 4000 + 5000 = 47000
    // VAT 15% = 7050
    expect(quote.nights).toBe(3);
    expect(quote.subtotalMinor).toBe(47000);
    expect(quote.taxMinor).toBe(7050);
    expect(quote.totalMinor).toBe(54050);
  });

  it('enforces min nights and closed-to-arrival', () => {
    expect(() =>
      quoteStay({
        unitId: 'u1',
        currency: 'GHS',
        checkIn: '2026-03-05',
        checkOut: '2026-03-06',
        adults: 1,
        baseRateMinor: 10000,
        includedGuests: 2,
        rateRules: [
          {
            id: 'r1',
            start: '2026-03-01',
            end: '2026-04-01',
            nightlyRateMinor: 10000,
            minNights: 2,
            priority: 1,
          },
        ],
        fees: [],
        taxes: [],
      }),
    ).toThrow(/Minimum stay/);

    expect(() =>
      quoteStay({
        unitId: 'u1',
        currency: 'GHS',
        checkIn: '2026-03-05',
        checkOut: '2026-03-06',
        adults: 1,
        baseRateMinor: 10000,
        includedGuests: 2,
        rateRules: [
          {
            id: 'r1',
            start: '2026-03-01',
            end: '2026-04-01',
            nightlyRateMinor: 10000,
            closedToArrival: true,
            priority: 1,
          },
        ],
        fees: [],
        taxes: [],
      }),
    ).toThrow(/Closed to arrival/);
  });

  it('handles inclusive tax extraction', () => {
    const quote = quoteStay({
      unitId: 'u1',
      currency: 'GHS',
      checkIn: '2026-03-05',
      checkOut: '2026-03-06',
      adults: 1,
      baseRateMinor: 11500,
      includedGuests: 2,
      rateRules: [],
      fees: [],
      taxes: [
        {
          id: 't1',
          name: 'VAT',
          percent: 15,
          appliesTo: 'room',
          compoundOrder: 1,
          start: '2026-01-01',
          end: '2027-01-01',
          inclusive: true,
        },
      ],
    });
    expect(quote.totalMinor).toBe(11500);
    expect(quote.taxMinor).toBe(0); // inclusive taxes not added on top
    expect(quote.lines.find((l) => l.type === 'tax')?.amountMinor).toBe(1500);
  });
});
