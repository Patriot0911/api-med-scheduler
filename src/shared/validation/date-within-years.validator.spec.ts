import { isWithinYears } from './date-within-years.validator';

describe('isWithinYears', () => {
  const now = new Date('2026-12-17T10:00:00.000Z');

  it('accepts dates inside the range, bounds included', () => {
    expect(isWithinYears(now, 5, now)).toBe(true);
    expect(isWithinYears(new Date('2031-12-17T10:00:00.000Z'), 5, now)).toBe(true);
    expect(isWithinYears(new Date('2021-12-17T10:00:00.000Z'), 5, now)).toBe(true);
  });

  it('rejects dates outside the range', () => {
    expect(isWithinYears(new Date('2031-12-17T10:00:00.001Z'), 5, now)).toBe(false);
    expect(isWithinYears(new Date('2021-12-17T09:59:59.999Z'), 5, now)).toBe(false);
    expect(isWithinYears(new Date('0001-01-01T00:00:00.000Z'), 5, now)).toBe(false);
  });

  it('leaves non-dates to other validators', () => {
    expect(isWithinYears('2026-12-17', 5, now)).toBe(true);
    expect(isWithinYears(new Date('nope'), 5, now)).toBe(true);
  });
});
