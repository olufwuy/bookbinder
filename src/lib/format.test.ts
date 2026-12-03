import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, splitHoursMinutes } from './format';

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [5000, '0:05'],
    [754000, '12:34'],
    [3599499, '59:59'],
    [3600000, '1:00:00'],
    [4090000, '1:08:10'],
    [-5, '0:00'],
  ])('%i ms -> %s', (ms, out) => expect(formatClock(ms)).toBe(out));
});

describe('splitHoursMinutes', () => {
  it('splits and rounds', () => {
    expect(splitHoursMinutes(11 * 3600000 + 23 * 60000)).toEqual({
      hours: 11,
      minutes: 23,
    });
    expect(splitHoursMinutes(59 * 60000 + 40000)).toEqual({
      hours: 1,
      minutes: 0,
    });
    expect(splitHoursMinutes(0)).toEqual({ hours: 0, minutes: 0 });
  });
});

describe('formatDuration', () => {
  const t = ((k: string, o?: object) =>
    `${k}${o ? JSON.stringify(o) : ''}`) as never;
  it('picks the unit', () => {
    expect(formatDuration(7500000, t)).toBe(
      'duration.hm{"hours":2,"minutes":5}',
    );
    expect(formatDuration(420000, t)).toBe('duration.m{"minutes":7}');
    expect(formatDuration(10000, t)).toBe('duration.lessThanMinute');
  });
});
