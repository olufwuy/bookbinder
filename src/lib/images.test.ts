import { expect, it } from 'vitest';
import { isSingleImage } from './images';

it('detects a single image, case-insensitive', () => {
  expect(isSingleImage(['/a/Обложка & 1.JPG'])).toBe(true);
  expect(isSingleImage(['/a/b.webp'])).toBe(true);
  expect(isSingleImage(['/a/b.png', '/a/c.png'])).toBe(false);
  expect(isSingleImage(['/a/png'])).toBe(false);
  expect(isSingleImage(['/a/b.mp3'])).toBe(false);
  expect(isSingleImage([])).toBe(false);
});
