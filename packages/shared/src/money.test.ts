import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  addMinor,
  allocateMinor,
  assertCurrencyCode,
  assertMinorInt,
  bankersRound,
  compareMinor,
  formatMinor,
  isMinorInt,
  minorToDecimal,
  multiplyMinor,
  percentOfMinor,
  subtractMinor,
  sumMinor,
} from './money';

describe('money utilities', () => {
  it('validates currency codes', () => {
    expect(assertCurrencyCode('GHS')).toBe('GHS');
    expect(assertCurrencyCode('USD')).toBe('USD');
    expect(() => assertCurrencyCode('ghs')).toThrow(/currency/i);
    expect(() => assertCurrencyCode('US')).toThrow(/currency/i);
    expect(() => assertCurrencyCode('USDT')).toThrow(/currency/i);
  });

  it('validates minor integer amounts', () => {
    expect(isMinorInt(0)).toBe(true);
    expect(isMinorInt(10)).toBe(true);
    expect(isMinorInt(-5)).toBe(true);
    expect(isMinorInt(1.2)).toBe(false);
    expect(isMinorInt(Number.NaN)).toBe(false);
    expect(isMinorInt(Infinity)).toBe(false);
    expect(isMinorInt('1')).toBe(false);
    expect(assertMinorInt(42)).toBe(42);
    expect(() => assertMinorInt(1.1, 'price')).toThrow(/price/);
  });

  it('adds/subtracts/sums minor units', () => {
    expect(addMinor(100, 20)).toBe(120);
    expect(subtractMinor(100, 20)).toBe(80);
    expect(sumMinor([10, 20, -5])).toBe(25);
    expect(sumMinor([])).toBe(0);
    expect(() => addMinor(1.1, 2)).toThrow();
  });

  it('compares minor units', () => {
    expect(compareMinor(1, 2)).toBe(-1);
    expect(compareMinor(2, 2)).toBe(0);
    expect(compareMinor(3, 2)).toBe(1);
  });

  it('uses bankers rounding (half to even)', () => {
    expect(bankersRound(2.5)).toBe(2);
    expect(bankersRound(3.5)).toBe(4);
    expect(bankersRound(-2.5)).toBe(-2);
    expect(bankersRound(-3.5)).toBe(-4);
    expect(bankersRound(2.4)).toBe(2);
    expect(bankersRound(2.6)).toBe(3);
    expect(bankersRound(0)).toBe(0);
    expect(() => bankersRound(Number.POSITIVE_INFINITY)).toThrow(/finite/);
  });

  it('multiplies and applies percentages with bankers rounding', () => {
    expect(multiplyMinor(100, 1.5)).toBe(150);
    expect(multiplyMinor(1, 2.5)).toBe(2); // half-even
    expect(multiplyMinor(1, 3.5)).toBe(4);
    expect(percentOfMinor(200, 10)).toBe(20);
    expect(percentOfMinor(333, 10)).toBe(33);
    expect(() => multiplyMinor(1.2, 2)).toThrow(/integer/);
    expect(() => multiplyMinor(1, Number.NaN)).toThrow(/finite/);
    expect(() => percentOfMinor(100, Number.NaN)).toThrow(/finite/);
  });

  it('allocates minor units without losing remainder', () => {
    expect(allocateMinor(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateMinor(0, [1, 2])).toEqual([0, 0]);
    expect(allocateMinor(5, [])).toEqual([]);
    expect(allocateMinor(10, [0, 0])).toEqual([5, 5]);
    expect(allocateMinor(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(() => allocateMinor(10, [1, -1])).toThrow(/weights/);
  });

  it('formats and converts minor units', () => {
    expect(formatMinor(12345, 'GHS')).toBe('GHS 123.45');
    expect(formatMinor(-5, 'USD')).toBe('-USD 0.05');
    expect(formatMinor(100, 'GHS', 0)).toBe('GHS 100');
    expect(minorToDecimal(12345, 2)).toBe(123.45);
    expect(minorToDecimal(12345)).toBe(123.45);
    expect(() => formatMinor(1.1, 'GHS')).toThrow(/integer/);
    expect(() => formatMinor(1, 'NOPE')).toThrow(/currency/);
    expect(() => formatMinor(1, 'GHS', -1)).toThrow(/fractionDigits/);
    expect(() => minorToDecimal(1, 7)).toThrow(/fractionDigits/);
  });

  it('property: add/subtract round-trip', () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        expect(subtractMinor(addMinor(a, b), b)).toBe(a);
      }),
    );
  });

  it('property: allocation sums to total and preserves sign/size', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 20 }),
        (total, weights) => {
          const parts = allocateMinor(total, weights);
          expect(parts).toHaveLength(weights.length);
          expect(sumMinor(parts)).toBe(total);
          for (const part of parts) {
            expect(Number.isInteger(part)).toBe(true);
          }
          const absTotal = Math.abs(total);
          for (const part of parts) {
            expect(Math.abs(part)).toBeLessThanOrEqual(absTotal);
          }
        },
      ),
    );
  });

  it('property: bankers rounding is deterministic and within 1 unit', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 1_000_000 }), (n) => {
        // .5 cases land on even
        const half = n + 0.5;
        const rounded = bankersRound(half);
        expect(Math.abs(rounded - half)).toBe(0.5);
        expect(Math.abs(rounded % 2)).toBe(0);

        // any value rounds within 0.5
        const v = n / 3;
        const r = bankersRound(v);
        expect(Math.abs(r - v)).toBeLessThanOrEqual(0.5 + 1e-9);
      }),
    );
  });

  it('property: percentOfMinor is monotonic for non-negative amounts/percents', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 0, max: 1000 }),
        (amount, p1, p2) => {
          const lo = Math.min(p1, p2);
          const hi = Math.max(p1, p2);
          expect(percentOfMinor(amount, hi)).toBeGreaterThanOrEqual(percentOfMinor(amount, lo));
        },
      ),
    );
  });
});
