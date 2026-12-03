import { describe, expect, it } from 'vitest';
import en from './en.json';
import ru from './ru.json';
import sl from './sl.json';

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [prefix + k] : keys(v, `${prefix}${k}.`),
  );
}

describe('locales', () => {
  const reference = keys(en).sort();
  it.each([
    ['ru', ru],
    ['sl', sl],
  ])('%s has the same keys as en', (_name, locale) => {
    expect(keys(locale).sort()).toEqual(reference);
  });
});
