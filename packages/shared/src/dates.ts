/**
 * Date and timezone utilities (P0-36).
 *
 * Stay dates are ISO YYYY-MM-DD strings in property timezone semantics.
 * Stay ranges are half-open: [check_in, check_out).
 */

export type IsoDate = string;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface ZonedDateTimeParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number;
  minute: number;
  second: number;
}

export function isValidIsoDate(value: string): value is IsoDate {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseIsoDate(value: string): IsoDate {
  if (!isValidIsoDate(value)) {
    throw new RangeError(`Invalid ISO date (YYYY-MM-DD): ${value}`);
  }
  return value;
}

export function formatIsoDate(date: { year: number; month: number; day: number }): IsoDate {
  const { year, month, day } = date;
  const value = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return parseIsoDate(value);
}

export function isoDateToUtcDate(isoDate: IsoDate): Date {
  parseIsoDate(isoDate);
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function utcDateToIsoDate(date: Date): IsoDate {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid Date');
  }
  return formatIsoDate({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

export function compareIsoDate(a: IsoDate, b: IsoDate): -1 | 0 | 1 {
  parseIsoDate(a);
  parseIsoDate(b);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function addDays(isoDate: IsoDate, days: number): IsoDate {
  parseIsoDate(isoDate);
  if (!Number.isInteger(days)) {
    throw new RangeError(`days must be an integer, got ${days}`);
  }
  const d = isoDateToUtcDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return utcDateToIsoDate(d);
}

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Invalid year/month: ${year}-${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isHalfOpenRangeValid(start: IsoDate, endExclusive: IsoDate): boolean {
  parseIsoDate(start);
  parseIsoDate(endExclusive);
  return start < endExclusive;
}

export function assertHalfOpenRange(start: IsoDate, endExclusive: IsoDate): void {
  if (!isHalfOpenRangeValid(start, endExclusive)) {
    throw new RangeError(`Invalid half-open range: [${start}, ${endExclusive})`);
  }
}

export function nightsBetween(checkIn: IsoDate, checkOut: IsoDate): number {
  assertHalfOpenRange(checkIn, checkOut);
  const start = isoDateToUtcDate(checkIn).getTime();
  const end = isoDateToUtcDate(checkOut).getTime();
  return Math.round((end - start) / 86_400_000);
}

export function eachNight(checkIn: IsoDate, checkOut: IsoDate): IsoDate[] {
  const nights = nightsBetween(checkIn, checkOut);
  const result: IsoDate[] = [];
  for (let i = 0; i < nights; i += 1) {
    result.push(addDays(checkIn, i));
  }
  return result;
}

/** Half-open overlap: [aStart, aEnd) intersects [bStart, bEnd). */
export function rangesOverlap(
  aStart: IsoDate,
  aEndExclusive: IsoDate,
  bStart: IsoDate,
  bEndExclusive: IsoDate,
): boolean {
  assertHalfOpenRange(aStart, aEndExclusive);
  assertHalfOpenRange(bStart, bEndExclusive);
  return aStart < bEndExclusive && bStart < aEndExclusive;
}

/** Is date inside [start, endExclusive)? */
export function isDateInRange(date: IsoDate, start: IsoDate, endExclusive: IsoDate): boolean {
  parseIsoDate(date);
  assertHalfOpenRange(start, endExclusive);
  return date >= start && date < endExclusive;
}

export function isWeekendNight(isoDate: IsoDate): boolean {
  parseIsoDate(isoDate);
  const day = isoDateToUtcDate(isoDate).getUTCDay(); // 0 Sun ... 6 Sat
  return day === 5 || day === 6; // Friday or Saturday night
}

export function getIsoDateInTimeZone(date: Date, timeZone: string): IsoDate {
  assertValidTimeZone(timeZone);
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid Date');
  }
  const parts = getZonedParts(date, timeZone);
  return formatIsoDate(parts);
}

export function getZonedDateTimeParts(date: Date, timeZone: string): ZonedDateTimeParts {
  assertValidTimeZone(timeZone);
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid Date');
  }
  return getZonedParts(date, timeZone);
}

/**
 * Convert a wall-clock datetime in a timezone to a UTC Date.
 * Uses iterative offset resolution (handles DST transitions).
 */
export function zonedDateTimeToUtc(parts: ZonedDateTimeParts, timeZone: string): Date {
  assertValidTimeZone(timeZone);
  validateZonedParts(parts);

  let utcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  // Two passes resolve most DST offsets.
  for (let i = 0; i < 3; i += 1) {
    const actual = getZonedParts(new Date(utcMs), timeZone);
    const desiredMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const actualMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    );
    const diff = desiredMs - actualMs;
    if (diff === 0) break;
    utcMs += diff;
  }

  return new Date(utcMs);
}

/** UTC instant for start of a local day in a timezone. */
export function startOfDayUtc(isoDate: IsoDate, timeZone: string): Date {
  parseIsoDate(isoDate);
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  return zonedDateTimeToUtc({ year, month, day, hour: 0, minute: 0, second: 0 }, timeZone);
}

export function assertValidTimeZone(timeZone: string): string {
  if (typeof timeZone !== 'string' || timeZone.trim() === '') {
    throw new RangeError('timeZone must be a non-empty IANA timezone string');
  }
  try {
    Intl.DateTimeFormat('en-US', { timeZone }).format(new Date(0));
  } catch {
    throw new RangeError(`Invalid IANA timezone: ${timeZone}`);
  }
  return timeZone;
}

function validateZonedParts(parts: ZonedDateTimeParts): void {
  const { year, month, day, hour, minute, second } = parts;
  for (const [name, value] of Object.entries({ year, month, day, hour, minute, second })) {
    if (!Number.isInteger(value)) {
      throw new RangeError(`${name} must be an integer`);
    }
  }
  formatIsoDate({ year, month, day });
  if (hour < 0 || hour > 23) throw new RangeError(`Invalid hour: ${hour}`);
  if (minute < 0 || minute > 59) throw new RangeError(`Invalid minute: ${minute}`);
  if (second < 0 || second > 59) throw new RangeError(`Invalid second: ${second}`);
}

function getZonedParts(date: Date, timeZone: string): ZonedDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const raw = parts.find((p) => p.type === type)?.value;
    return Number(raw);
  };

  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}
