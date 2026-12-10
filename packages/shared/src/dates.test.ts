import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  addDays,
  assertHalfOpenRange,
  assertValidTimeZone,
  compareIsoDate,
  daysInMonth,
  eachNight,
  formatIsoDate,
  getIsoDateInTimeZone,
  getZonedDateTimeParts,
  isDateInRange,
  isHalfOpenRangeValid,
  isValidIsoDate,
  isWeekendNight,
  nightsBetween,
  parseIsoDate,
  rangesOverlap,
  startOfDayUtc,
  utcDateToIsoDate,
  zonedDateTimeToUtc,
} from './dates';

describe('date utilities', () => {
  it('validates and parses ISO dates', () => {
    expect(isValidIsoDate('2026-05-07')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);
    expect(isValidIsoDate('nope')).toBe(false);
    expect(parseIsoDate('2026-05-07')).toBe('2026-05-07');
    expect(() => parseIsoDate('2026-2-7')).toThrow(/Invalid ISO date/);
  });

  it('formats and converts dates', () => {
    expect(formatIsoDate({ year: 2026, month: 5, day: 7 })).toBe('2026-05-07');
    expect(utcDateToIsoDate(new Date('2026-05-07T12:34:56Z'))).toBe('2026-05-07');
    expect(() => formatIsoDate({ year: 2026, month: 2, day: 30 })).toThrow(/Invalid ISO date/);
    expect(() => utcDateToIsoDate(new Date('bad'))).toThrow(/Invalid Date/);
  });

  it('compares and adds days', () => {
    expect(compareIsoDate('2026-05-07', '2026-05-08')).toBe(-1);
    expect(compareIsoDate('2026-05-08', '2026-05-08')).toBe(0);
    expect(compareIsoDate('2026-05-09', '2026-05-08')).toBe(1);
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(() => addDays('2026-05-01', 1.5)).toThrow(/integer/);
  });

  it('handles month/day helpers', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(() => daysInMonth(2026, 13)).toThrow(/Invalid year\/month/);
  });

  it('validates half-open ranges and night counts', () => {
    expect(isHalfOpenRangeValid('2026-05-01', '2026-05-04')).toBe(true);
    expect(isHalfOpenRangeValid('2026-05-01', '2026-05-01')).toBe(false);
    expect(isHalfOpenRangeValid('2026-05-04', '2026-05-01')).toBe(false);
    expect(() => assertHalfOpenRange('2026-05-04', '2026-05-01')).toThrow(/half-open range/);

    expect(nightsBetween('2026-05-01', '2026-05-04')).toBe(3);
    expect(eachNight('2026-05-01', '2026-05-04')).toEqual([
      '2026-05-01',
      '2026-05-02',
      '2026-05-03',
    ]);
  });

  it('detects half-open overlap and membership', () => {
    expect(rangesOverlap('2026-05-01', '2026-05-03', '2026-05-03', '2026-05-05')).toBe(false);
    expect(rangesOverlap('2026-05-01', '2026-05-04', '2026-05-03', '2026-05-05')).toBe(true);
    expect(rangesOverlap('2026-05-01', '2026-05-02', '2026-05-01', '2026-05-02')).toBe(true);
    expect(rangesOverlap('2026-05-01', '2026-05-05', '2026-05-02', '2026-05-03')).toBe(true);

    expect(isDateInRange('2026-05-01', '2026-05-01', '2026-05-03')).toBe(true);
    expect(isDateInRange('2026-05-03', '2026-05-01', '2026-05-03')).toBe(false);
    expect(isDateInRange('2026-04-30', '2026-05-01', '2026-05-03')).toBe(false);
  });

  it('identifies weekend nights (Fri/Sat)', () => {
    expect(isWeekendNight('2026-05-08')).toBe(true); // Friday
    expect(isWeekendNight('2026-05-09')).toBe(true); // Saturday
    expect(isWeekendNight('2026-05-10')).toBe(false); // Sunday
  });

  it('supports timezone helpers', () => {
    expect(assertValidTimeZone('Africa/Accra')).toBe('Africa/Accra');
    expect(() => assertValidTimeZone('')).toThrow(/timezone/);
    expect(() => assertValidTimeZone('Mars/Phobos')).toThrow(/Invalid IANA timezone/);

    const date = new Date('2026-05-07T23:30:00Z');
    expect(getIsoDateInTimeZone(date, 'UTC')).toBe('2026-05-07');
    // Accra is UTC+0, so same date.
    expect(getIsoDateInTimeZone(date, 'Africa/Accra')).toBe('2026-05-07');
    // Asia/Tokyo is +9, so this is next day.
    expect(getIsoDateInTimeZone(date, 'Asia/Tokyo')).toBe('2026-05-08');

    expect(getZonedDateTimeParts(new Date('2026-05-07T01:02:03Z'), 'UTC')).toEqual({
      year: 2026,
      month: 5,
      day: 7,
      hour: 1,
      minute: 2,
      second: 3,
    });

    expect(() => getIsoDateInTimeZone(new Date('bad'), 'UTC')).toThrow(/Invalid Date/);
    expect(() => getZonedDateTimeParts(new Date('bad'), 'UTC')).toThrow(/Invalid Date/);
    expect(() => assertValidTimeZone(123 as unknown as string)).toThrow(/timezone/);
  });

  it('converts zoned datetime to UTC and gives start-of-day UTC', () => {
    const utc = zonedDateTimeToUtc(
      { year: 2026, month: 5, day: 7, hour: 14, minute: 30, second: 0 },
      'Africa/Accra',
    );
    expect(utc.toISOString()).toBe('2026-05-07T14:30:00.000Z');

    const tokyo = zonedDateTimeToUtc(
      { year: 2026, month: 5, day: 7, hour: 9, minute: 0, second: 0 },
      'Asia/Tokyo',
    );
    expect(tokyo.toISOString()).toBe('2026-05-07T00:00:00.000Z');

    const start = startOfDayUtc('2026-05-07', 'Africa/Accra');
    expect(start.toISOString()).toBe('2026-05-07T00:00:00.000Z');

    expect(() =>
      zonedDateTimeToUtc({ year: 2026, month: 2, day: 30, hour: 0, minute: 0, second: 0 }, 'UTC'),
    ).toThrow(/Invalid ISO date/);
    expect(() =>
      zonedDateTimeToUtc({ year: 2026, month: 5, day: 7, hour: 24, minute: 0, second: 0 }, 'UTC'),
    ).toThrow(/Invalid hour/);
    expect(() =>
      zonedDateTimeToUtc({ year: 2026, month: 5, day: 7, hour: 0, minute: 60, second: 0 }, 'UTC'),
    ).toThrow(/Invalid minute/);
    expect(() =>
      zonedDateTimeToUtc({ year: 2026, month: 5, day: 7, hour: 0, minute: 0, second: 60 }, 'UTC'),
    ).toThrow(/Invalid second/);
    expect(() =>
      zonedDateTimeToUtc({ year: 2026, month: 5, day: 7, hour: 1.2, minute: 0, second: 0 }, 'UTC'),
    ).toThrow(/integer/);
  });

  it('property: addDays then difference returns original interval', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2000, max: 2035 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: -365, max: 365 }),
        (year, month, day, delta) => {
          const start = formatIsoDate({ year, month, day });
          const end = addDays(start, delta);
          const back = addDays(end, -delta);
          expect(back).toBe(start);
        },
      ),
    );
  });

  it('property: half-open ranges overlap iff they share a night', () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date('2020-01-01T00:00:00Z'),
          max: new Date('2030-01-01T00:00:00Z'),
          noInvalidDate: true,
        }),
        fc.integer({ min: 1, max: 14 }),
        fc.date({
          min: new Date('2020-01-01T00:00:00Z'),
          max: new Date('2030-01-01T00:00:00Z'),
          noInvalidDate: true,
        }),
        fc.integer({ min: 1, max: 14 }),
        (a, aNights, b, bNights) => {
          const aStart = utcDateToIsoDate(a);
          const aEnd = addDays(aStart, aNights);
          const bStart = utcDateToIsoDate(b);
          const bEnd = addDays(bStart, bNights);

          const overlap = rangesOverlap(aStart, aEnd, bStart, bEnd);
          const nightsA = new Set(eachNight(aStart, aEnd));
          const shared = eachNight(bStart, bEnd).some((night) => nightsA.has(night));
          expect(overlap).toBe(shared);
        },
      ),
    );
  });

  it('property: nightsBetween equals eachNight length', () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date('2020-01-01T00:00:00Z'),
          max: new Date('2035-01-01T00:00:00Z'),
          noInvalidDate: true,
        }),
        fc.integer({ min: 1, max: 30 }),
        (startDate, nights) => {
          const checkIn = utcDateToIsoDate(startDate);
          const checkOut = addDays(checkIn, nights);
          expect(nightsBetween(checkIn, checkOut)).toBe(nights);
          expect(eachNight(checkIn, checkOut)).toHaveLength(nights);
        },
      ),
    );
  });

  it('property: startOfDayUtc round trips in stable timezones', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2020, max: 2035 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        fc.constantFrom('UTC', 'Africa/Accra'),
        (year, month, day, timeZone) => {
          const iso = formatIsoDate({ year, month, day });
          const start = startOfDayUtc(iso, timeZone);
          expect(getIsoDateInTimeZone(start, timeZone)).toBe(iso);
        },
      ),
    );
  });
});
