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

const SUFFIX = /_(zero|one|two|few|many|other)$/;
const isPlural = (k: string) => SUFFIX.test(k);
const baseOf = (k: string) => k.replace(SUFFIX, '');

/** Expected full key set of `lang`: plural keys expanded to its plural categories. */
function expected(lang: string): string[] {
  const cats = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
  const out = new Set<string>();
  for (const k of keys(en)) {
    if (isPlural(k)) cats.forEach((c) => out.add(`${baseOf(k)}_${c}`));
    else out.add(k);
  }
  return [...out].sort();
}

describe('locales', () => {
  it('en plural keys use exactly one/other', () => {
    expect(keys(en).filter(isPlural).sort()).toEqual(
      keys(en)
        .filter(isPlural)
        .map(baseOf)
        .flatMap((b) => [`${b}_one`, `${b}_other`])
        .filter((k, i, a) => a.indexOf(k) === i)
        .sort(),
    );
    expect(expected('en')).toEqual(keys(en).sort());
  });

  it.each([
    ['ru', ru],
    ['sl', sl],
  ])(
    '%s has all plural suffixes of its language and the en keys',
    (lang, l) => {
      expect(keys(l).sort()).toEqual(expected(lang));
    },
  );
});
