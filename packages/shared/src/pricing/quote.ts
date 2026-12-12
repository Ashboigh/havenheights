export type MoneyMinor = number;

export interface NightRate {
  date: string; // YYYY-MM-DD (night of check-in + offset)
  amountMinor: MoneyMinor;
  rateRuleId?: string;
}

export interface RateRuleInput {
  id: string;
  start: string; // inclusive YYYY-MM-DD
  end: string; // exclusive YYYY-MM-DD
  nightlyRateMinor: MoneyMinor;
  weekendRateMinor?: MoneyMinor | null;
  minNights?: number | null;
  maxNights?: number | null;
  closedToArrival?: boolean;
  closedToDeparture?: boolean;
  priority: number;
}

export interface FeeInput {
  id: string;
  name: string;
  calc: 'per_stay' | 'per_night' | 'per_guest_night' | 'percent';
  amountMinor?: MoneyMinor | null;
  percent?: number | null;
  taxable: boolean;
  active: boolean;
}

export interface TaxRateInput {
  id: string;
  name: string;
  percent: number;
  appliesTo: string;
  compoundOrder: number;
  start: string; // inclusive
  end: string; // exclusive
  inclusive: boolean;
}

export interface PromoInput {
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  validStart?: string | null;
  validEnd?: string | null;
  minNights?: number | null;
  unitScope?: string[] | null;
  maxUses?: number | null;
  usedCount?: number;
  active: boolean;
}

export interface QuoteInput {
  unitId: string;
  currency: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  adults: number;
  children?: number;
  baseRateMinor: MoneyMinor;
  includedGuests: number;
  extraGuestFeeMinor?: MoneyMinor;
  rateRules: RateRuleInput[];
  fees: FeeInput[];
  taxes: TaxRateInput[];
  promo?: PromoInput | null;
}

export interface QuoteLine {
  type: 'room' | 'fee' | 'discount' | 'tax';
  label: string;
  amountMinor: MoneyMinor;
  meta?: Record<string, unknown>;
}

export interface QuoteResult {
  currency: string;
  nights: number;
  lines: QuoteLine[];
  subtotalMinor: MoneyMinor;
  taxMinor: MoneyMinor;
  totalMinor: MoneyMinor;
  nightly: NightRate[];
  snapshot: Record<string, unknown>;
}

export class QuoteError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function parseDate(date: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new QuoteError('INVALID_DATE', `Invalid date: ${date}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.toISOString().slice(0, 10) !== date)
    throw new QuoteError('INVALID_DATE', `Invalid date: ${date}`);
  return d;
}

function addDays(date: string, days: number): string {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function nightsBetween(checkIn: string, checkOut: string): string[] {
  const start = parseDate(checkIn);
  const end = parseDate(checkOut);
  const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (nights <= 0) throw new QuoteError('INVALID_STAY', 'check_out must be after check_in');
  const out: string[] = [];
  for (let i = 0; i < nights; i++) out.push(addDays(checkIn, i));
  return out;
}

function isWeekend(date: string): boolean {
  const day = parseDate(date).getUTCDay();
  return day === 5 || day === 6; // Fri/Sat nights
}

function inRange(date: string, start: string, end: string): boolean {
  // [start, end)
  return date >= start && date < end;
}

function roundMinor(value: number): MoneyMinor {
  // banker's rounding to integer minor units
  const floor = Math.floor(value);
  const frac = value - floor;
  if (Math.abs(frac - 0.5) < 1e-9) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(value);
}

export function quoteStay(input: QuoteInput): QuoteResult {
  const nights = nightsBetween(input.checkIn, input.checkOut);
  const guestCount = input.adults + (input.children ?? 0);
  if (input.adults < 1) throw new QuoteError('INVALID_GUESTS', 'At least one adult is required');

  const nightly: NightRate[] = nights.map((date) => {
    const applicable = input.rateRules
      .filter((r) => inRange(date, r.start, r.end))
      .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
    const rule = applicable[0];
    if (rule) {
      if (rule.closedToArrival && date === input.checkIn) {
        throw new QuoteError('CLOSED_TO_ARRIVAL', `Closed to arrival on ${date}`);
      }
      if (rule.closedToDeparture && addDays(date, 1) === input.checkOut) {
        throw new QuoteError('CLOSED_TO_DEPARTURE', `Closed to departure on ${input.checkOut}`);
      }
      const min = rule.minNights ?? undefined;
      const max = rule.maxNights ?? undefined;
      if (min && nights.length < min)
        throw new QuoteError('MIN_NIGHTS', `Minimum stay is ${min} nights`);
      if (max && nights.length > max)
        throw new QuoteError('MAX_NIGHTS', `Maximum stay is ${max} nights`);
      const amountMinor =
        isWeekend(date) && rule.weekendRateMinor != null
          ? rule.weekendRateMinor
          : rule.nightlyRateMinor;
      return { date, amountMinor, rateRuleId: rule.id };
    }
    return { date, amountMinor: input.baseRateMinor };
  });

  const lines: QuoteLine[] = [];
  const roomTotal = nightly.reduce((sum, n) => sum + n.amountMinor, 0);
  lines.push({
    type: 'room',
    label: `${nights.length} night(s)`,
    amountMinor: roomTotal,
    meta: { nightly },
  });

  const extraGuests = Math.max(0, guestCount - input.includedGuests);
  const extraGuestFeeMinor = input.extraGuestFeeMinor ?? 0;
  let extraTotal = 0;
  if (extraGuests > 0 && extraGuestFeeMinor > 0) {
    extraTotal = extraGuests * extraGuestFeeMinor * nights.length;
    lines.push({
      type: 'fee',
      label: `Extra guest fee (${extraGuests} guest(s))`,
      amountMinor: extraTotal,
      meta: { extraGuests },
    });
  }

  let discountTotal = 0;
  if (input.promo && input.promo.active) {
    const p = input.promo;
    if (p.validStart && input.checkIn < p.validStart)
      throw new QuoteError('PROMO_INVALID', 'Promo code is not valid yet');
    if (p.validEnd && input.checkIn >= p.validEnd)
      throw new QuoteError('PROMO_INVALID', 'Promo code has expired');
    if (p.minNights && nights.length < p.minNights)
      throw new QuoteError('PROMO_INVALID', `Promo requires at least ${p.minNights} nights`);
    if (p.maxUses != null && (p.usedCount ?? 0) >= p.maxUses)
      throw new QuoteError('PROMO_INVALID', 'Promo code usage limit reached');
    if (p.unitScope && p.unitScope.length > 0 && !p.unitScope.includes(input.unitId))
      throw new QuoteError('PROMO_INVALID', 'Promo code does not apply to this unit');
    const baseForDiscount = roomTotal;
    const raw = p.kind === 'percent' ? (baseForDiscount * p.value) / 100 : p.value;
    discountTotal = -Math.min(baseForDiscount, roundMinor(raw));
    if (discountTotal < 0)
      lines.push({
        type: 'discount',
        label: `Promo ${p.code}`,
        amountMinor: discountTotal,
        meta: { code: p.code },
      });
  }

  let feeTotal = 0;
  for (const fee of input.fees.filter((f) => f.active)) {
    let amount = 0;
    if (fee.calc === 'per_stay') amount = fee.amountMinor ?? 0;
    else if (fee.calc === 'per_night') amount = (fee.amountMinor ?? 0) * nights.length;
    else if (fee.calc === 'per_guest_night')
      amount = (fee.amountMinor ?? 0) * guestCount * nights.length;
    else if (fee.calc === 'percent') amount = roundMinor((roomTotal * (fee.percent ?? 0)) / 100);
    if (amount !== 0) {
      feeTotal += amount;
      lines.push({
        type: 'fee',
        label: fee.name,
        amountMinor: amount,
        meta: { feeId: fee.id, taxable: fee.taxable, calc: fee.calc },
      });
    }
  }

  const taxableBase =
    roomTotal +
    extraTotal +
    discountTotal +
    lines.filter((l) => l.type === 'fee' && l.meta?.taxable).reduce((s, l) => s + l.amountMinor, 0);
  let taxableAmount = taxableBase;
  const taxes = [...input.taxes]
    .filter((t) => inRange(input.checkIn, t.start, t.end))
    .sort((a, b) => a.compoundOrder - b.compoundOrder || a.id.localeCompare(b.id));
  for (const tax of taxes) {
    if (tax.inclusive) {
      // extract tax from taxable amount: tax = amount - amount/(1+rate)
      const extracted = roundMinor(taxableAmount - taxableAmount / (1 + tax.percent / 100));
      if (extracted !== 0) {
        lines.push({
          type: 'tax',
          label: `${tax.name} (inclusive)`,
          amountMinor: extracted,
          meta: { taxId: tax.id, inclusive: true },
        });
        // taxableAmount remains same gross; inclusive tax is informational in total math below
      }
    } else {
      const amount = roundMinor(taxableAmount * (tax.percent / 100));
      lines.push({
        type: 'tax',
        label: tax.name,
        amountMinor: amount,
        meta: { taxId: tax.id, inclusive: false },
      });
      taxableAmount += amount; // compound
    }
  }

  const exclusiveTax = lines
    .filter((l) => l.type === 'tax' && !l.meta?.inclusive)
    .reduce((s, l) => s + l.amountMinor, 0);
  const subtotalMinor = roomTotal + extraTotal + discountTotal + feeTotal;
  const totalMinor = subtotalMinor + exclusiveTax;

  return {
    currency: input.currency,
    nights: nights.length,
    lines,
    subtotalMinor,
    taxMinor: exclusiveTax,
    totalMinor,
    nightly,
    snapshot: {
      version: 1,
      unitId: input.unitId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      adults: input.adults,
      children: input.children ?? 0,
      currency: input.currency,
      nightly,
      totals: { subtotalMinor, taxMinor: exclusiveTax, totalMinor },
      lines,
    },
  };
}
