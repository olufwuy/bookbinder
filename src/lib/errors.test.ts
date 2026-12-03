import { describe, expect, it } from 'vitest';
import i18n from '../i18n';
import { errorMessage } from './errors';

const t = i18n.t.bind(i18n);

describe('errorMessage', () => {
  it('translates a known code', async () => {
    await i18n.changeLanguage('en');
    const r = errorMessage({ code: 'ffmpeg_not_found', detail: 'x' }, t);
    expect(r).toEqual({ message: t('errors.ffmpeg_not_found'), detail: 'x' });
    expect(r.message).not.toBe(t('errors.unknown'));
  });

  it('falls back to unknown for an unknown code', () => {
    const r = errorMessage({ code: 'nope', detail: 'd' }, t);
    expect(r).toEqual({ message: t('errors.unknown'), detail: 'd' });
  });

  it.each([['boom'], [new Error('bad')], [null]])(
    'handles non-AppError %s',
    (e) => {
      expect(errorMessage(e, t)).toEqual({
        message: t('errors.unknown'),
        detail: String(e),
      });
    },
  );
});
