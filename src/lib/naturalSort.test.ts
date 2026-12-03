import { describe, expect, it } from 'vitest';
import cases from './naturalSort.cases.json';
import { naturalCompare } from './naturalSort';

describe('naturalCompare', () => {
  cases.forEach((c, i) => {
    it(`shared case #${i}`, () => {
      expect([...c.input].sort(naturalCompare)).toEqual(c.expected);
    });
  });

  it('returns 0 for equal strings', () => {
    expect(naturalCompare('a1.mp3', 'a1.mp3')).toBe(0);
  });

  it('is sign-symmetric', () => {
    for (const [a, b] of [
      ['1.mp3', '01.mp3'],
      ['a', 'B'],
      ['x', '1'],
    ]) {
      expect(Math.sign(naturalCompare(a, b))).toBe(
        -Math.sign(naturalCompare(b, a)),
      );
    }
  });
});
