/**
 * Money utilities (P0-36).
 *
 * All monetary amounts are integer minor units (e.g. pesewas/cents).
 * Never use floating point for money values.
 */

export type MinorUnits = number;

const ISO_CURRENCY_RE = /^[A-Z]{3}$/;

export function assertCurrencyCode(currency: string): string {
  if (!ISO_CURRENCY_RE.test(currency)) {
    throw new RangeError(`Invalid ISO 4217 currency code: ${currency}`);
  }
  return currency;
}

export function isMinorInt(value: unknown): value is MinorUnits {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value);
}

export function assertMinorInt(value: number, name = 'amount'): MinorUnits {
  if (!isMinorInt(value)) {
    throw new RangeError(`${name} must be a finite integer minor-unit amount, got ${value}`);
  }
  return value;
}

export function addMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return assertMinorInt(assertMinorInt(a, 'a') + assertMinorInt(b, 'b'), 'sum');
}

export function subtractMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return assertMinorInt(assertMinorInt(a, 'a') - assertMinorInt(b, 'b'), 'difference');
}

export function sumMinor(values: readonly MinorUnits[]): MinorUnits {
  let total = 0;
  for (const value of values) {
    total = addMinor(total, value);
  }
  return total;
}

export function compareMinor(a: MinorUnits, b: MinorUnits): -1 | 0 | 1 {
  assertMinorInt(a, 'a');
  assertMinorInt(b, 'b');
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Banker's rounding (round half to even).
 * Used when converting a decimal minor-unit calculation to an integer minor unit.
 */
export function bankersRound(value: number): MinorUnits {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Cannot round non-finite value: ${value}`);
  }

  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const floor = Math.floor(abs);
  const fraction = abs - floor;
  const epsilon = 1e-10;

  let result: number;
  if (Math.abs(fraction - 0.5) <= epsilon) {
    const rounded = floor % 2 === 0 ? floor : floor + 1;
    result = sign * rounded;
  } else {
    result = sign * Math.round(abs);
  }

  // Normalize -0.
  return result === 0 ? 0 : result;
}

/**
 * Multiply minor units by a decimal factor and round half-to-even.
 * Example: nightly rate 33333 * 1.5 nights factor.
 */
export function multiplyMinor(amount: MinorUnits, factor: number): MinorUnits {
  assertMinorInt(amount, 'amount');
  if (!Number.isFinite(factor)) {
    throw new RangeError(`factor must be finite, got ${factor}`);
  }
  return bankersRound(amount * factor);
}

/**
 * Apply a percentage (e.g. 10 means 10%) to a minor amount with banker's rounding.
 */
export function percentOfMinor(amount: MinorUnits, percent: number): MinorUnits {
  assertMinorInt(amount, 'amount');
  if (!Number.isFinite(percent)) {
    throw new RangeError(`percent must be finite, got ${percent}`);
  }
  return bankersRound((amount * percent) / 100);
}

/**
 * Allocate a total minor amount across integer weights.
 * Remainder units are distributed by largest fractional parts (deterministic),
 * ensuring the sum of parts equals the original total exactly.
 */
export function allocateMinor(total: MinorUnits, weights: readonly number[]): MinorUnits[] {
  assertMinorInt(total, 'total');
  if (weights.length === 0) return [];
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) {
    throw new RangeError('weights must be finite non-negative numbers');
  }

  const weightSum = weights.reduce<number>((sum, w) => sum + w, 0);
  if (weightSum === 0) {
    // Even split when all weights are zero.
    return allocateMinor(
      total,
      weights.map(() => 1),
    );
  }

  const raw = weights.map((w) => (total * w) / weightSum);
  const floors = raw.map((v) => Math.floor(v));
  let remainder = total - floors.reduce<number>((sum, v) => sum + v, 0);

  const order = raw
    .map((v, index) => ({ index, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);

  const result = [...floors];
  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    const index = order[i]!.index;
    result[index] = result[index]! + 1;
    remainder -= 1;
  }

  // Handle negative totals (refund allocations).
  if (total < 0) {
    const positive = allocateMinor(Math.abs(total), weights);
    return positive.map((v) => -v);
  }

  return result.map((v) => assertMinorInt(v, 'allocated'));
}

export function formatMinor(amount: MinorUnits, currency: string, fractionDigits = 2): string {
  assertMinorInt(amount, 'amount');
  assertCurrencyCode(currency);
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 6) {
    throw new RangeError(`fractionDigits must be an integer between 0 and 6`);
  }
  const factor = 10 ** fractionDigits;
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const whole = Math.floor(abs / factor);
  if (fractionDigits === 0) {
    return `${sign}${currency} ${whole}`;
  }
  const frac = String(abs % factor).padStart(fractionDigits, '0');
  return `${sign}${currency} ${whole}.${frac}`;
}

export function minorToDecimal(amount: MinorUnits, fractionDigits = 2): number {
  assertMinorInt(amount, 'amount');
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 6) {
    throw new RangeError(`fractionDigits must be an integer between 0 and 6`);
  }
  return amount / 10 ** fractionDigits;
}
