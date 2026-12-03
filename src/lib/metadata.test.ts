import { describe, expect, it } from 'vitest';
import type { Tags } from './api';
import { autoMetadata, chapterTitle, titleFromFileName } from './metadata';

const tags = (p: Partial<Tags> = {}): Tags => ({
  title: null,
  artist: null,
  albumArtist: null,
  album: null,
  composer: null,
  genre: null,
  year: null,
  track: null,
  ...p,
});

describe('autoMetadata', () => {
  it('uses the first non-empty album, else folder name', () => {
    expect(
      autoMetadata(
        [tags({ album: '  ' }), tags({ album: 'Мастер & Маргарита' })],
        'f',
      ).title,
    ).toBe('Мастер & Маргарита');
    expect(autoMetadata([tags()], "Book's 📚").title).toBe("Book's 📚");
  });
  it('author: per-file artist ?? albumArtist; narrator, year, defaults', () => {
    const m = autoMetadata(
      [
        tags({ albumArtist: 'AA', composer: 'Чтец', year: '2001' }),
        tags({ artist: 'Art' }),
      ],
      'f',
    );
    expect(m).toMatchObject({
      author: 'AA',
      narrator: 'Чтец',
      year: '2001',
      genre: 'Audiobook',
      description: '',
    });
    expect(autoMetadata([tags({ albumArtist: 'AA' })], 'f').author).toBe('AA');
  });
  it('author: first file with artist or albumArtist wins', () => {
    const m = autoMetadata(
      [tags(), tags({ albumArtist: 'AA' }), tags({ artist: 'Art' })],
      'f',
    );
    expect(m.author).toBe('AA');
  });
});

describe('titleFromFileName', () => {
  it.each([
    ['01 - Глава первая.mp3', '01 - Глава первая'],
    ['01.mp3', '01'],
    ['00.Wool.Holston.mp3', '00.Wool.Holston'],
    ["03. Tom's & Jerry 🎧.MP3", "03. Tom's & Jerry 🎧"],
    ['no_ext', 'no_ext'],
    ['.hidden', '.hidden'],
  ])('%s -> %s', (n, out) => expect(titleFromFileName(n)).toBe(out));
});

describe('chapterTitle', () => {
  const f = { name: '02 - Две.mp3' };
  it('modes', () => {
    expect(chapterTitle('filename', f, 'T', 1, String)).toBe('02 - Две');
    expect(chapterTitle('id3', f, ' T ', 1, String)).toBe('T');
    expect(chapterTitle('id3', f, null, 1, String)).toBe('02 - Две');
    expect(chapterTitle('numbered', f, 'T', 1, (n) => `Глава ${n}`)).toBe(
      'Глава 2',
    );
  });
});
