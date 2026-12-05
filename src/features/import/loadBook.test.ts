import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { ImportCancelled, loadBook, type LoadOptions } from './loadBook';

vi.mock('@tauri-apps/api/path', () => ({
  basename: (p: string) => Promise.resolve(p.split('/').filter(Boolean).pop()),
  dirname: (p: string) => Promise.resolve(p.split('/').slice(0, -1).join('/')),
}));
vi.mock('../../lib/api');

const audio = (name: string) => ({
  path: `/b/Книга & co/${name}`,
  relPath: name,
  name,
  size: 1,
  modifiedMs: 0,
});
const scanRes = (over: Partial<api.ScanResult> = {}): api.ScanResult => ({
  audio: [audio('01 - Один.mp3'), audio('02.mp3')],
  images: [],
  unsupported: ['x.txt'],
  ignoredCount: 0,
  hasSubfolders: false,
  ...over,
});
const tags = {
  title: 'T1',
  artist: 'Автор',
  albumArtist: null,
  album: null,
  composer: null,
  genre: null,
  year: null,
  track: null,
};
const probe = (path: string): api.ProbeResult => ({
  path,
  durationMs: 1000,
  tags,
  hasEmbeddedCover: true,
  bitrateKbps: null,
  channels: null,
  error: null,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.probeFiles).mockImplementation((p) =>
    Promise.resolve(p.map(probe)),
  );
  vi.mocked(api.pickCover).mockResolvedValue({
    kind: 'embedded',
    path: '/b/Книга & co/01 - Один.mp3',
  });
  vi.mocked(api.loadCover).mockResolvedValue('data:image/jpeg;base64,AA');
});

describe('loadBook', () => {
  it('folder: builds the book without asking when no subfolders', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(scanRes());
    const ask = vi.fn();
    const book = await loadBook(['/b/Книга & co'], ask);
    expect(ask).not.toHaveBeenCalled();
    expect(book?.metadata.title).toBe('Книга & co');
    expect(book?.metadata.author).toBe('Автор');
    expect(book?.chapters.map((c) => c.title)).toEqual(['01 - Один', '02']);
    expect(book?.coverPreview).toBe('data:image/jpeg;base64,AA');
    expect(book?.unsupported).toEqual(['x.txt']);
    expect(api.pickCover).toHaveBeenCalledWith(
      [],
      '/b/Книга & co/01 - Один.mp3',
      true,
    );
  });

  it('rescans with subfolders on "yes", not on "no"', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(
      scanRes({ hasSubfolders: true }),
    );
    await loadBook(['/b'], () => Promise.resolve('yes'));
    expect(api.scanFolder).toHaveBeenLastCalledWith('/b', true);
    vi.mocked(api.scanFolder).mockClear();
    await loadBook(['/b'], () => Promise.resolve('no'));
    expect(api.scanFolder).toHaveBeenCalledTimes(1);
  });

  it('"cancel" aborts the import without probing', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(
      scanRes({ hasSubfolders: true }),
    );
    await expect(
      loadBook(['/b'], () => Promise.resolve('cancel')),
    ).rejects.toBeInstanceOf(ImportCancelled);
    expect(api.probeFiles).not.toHaveBeenCalled();
  });

  it('a failed cover preview does not break the import', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(scanRes());
    vi.mocked(api.loadCover).mockRejectedValue({
      code: 'cover_load_failed',
      detail: '',
    });
    const book = await loadBook(['/b'], vi.fn());
    expect(book?.coverPreview).toBeNull();
    expect(book?.chapters).toHaveLength(2);
  });

  it('empty basename (disk root) gives an empty title', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(
      scanRes({ audio: [audio('02.mp3')] }),
    );
    const book = await loadBook(['/'], vi.fn());
    expect(book?.metadata.title).toBe('');
  });

  it('returns null for a folder without mp3 and skips probing', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(scanRes({ audio: [] }));
    expect(await loadBook(['/b'], vi.fn())).toBeNull();
    expect(api.probeFiles).not.toHaveBeenCalled();
  });

  it('single path that is not a folder falls back to scan_files', async () => {
    vi.mocked(api.scanFolder).mockRejectedValue({
      code: 'folder_not_found',
      detail: '',
    });
    vi.mocked(api.scanFiles).mockResolvedValue(scanRes());
    const book = await loadBook(['/b/Книга & co/02.mp3'], vi.fn());
    expect(api.scanFiles).toHaveBeenCalledWith(['/b/Книга & co/02.mp3']);
    expect(book?.sourceFolder).toBe('/b/Книга & co');
  });

  it('multiple paths go to scan_files; other errors propagate', async () => {
    vi.mocked(api.scanFiles).mockResolvedValue(scanRes());
    await loadBook(['/a.mp3', '/b.mp3'], vi.fn());
    expect(api.scanFolder).not.toHaveBeenCalled();
    vi.mocked(api.scanFolder).mockRejectedValue({
      code: 'folder_read_failed',
      detail: '',
    });
    await expect(loadBook(['/b'], vi.fn())).rejects.toEqual({
      code: 'folder_read_failed',
      detail: '',
    });
  });

  const opts = (over: Partial<LoadOptions> = {}): LoadOptions => ({
    includeSubfolders: 'ask',
    chapterTitles: 'filename',
    defaultSort: 'natural',
    chapterLabel: (n) => `Глава ${n}`,
    ...over,
  });

  it('subfolders "always" scans with them at once, without asking', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(
      scanRes({ hasSubfolders: true }),
    );
    const ask = vi.fn();
    await loadBook(['/b'], ask, opts({ includeSubfolders: 'always' }));
    expect(api.scanFolder).toHaveBeenCalledTimes(1);
    expect(api.scanFolder).toHaveBeenCalledWith('/b', true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('subfolders "never" scans without them and does not ask', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(
      scanRes({ hasSubfolders: true }),
    );
    const ask = vi.fn();
    await loadBook(['/b'], ask, opts({ includeSubfolders: 'never' }));
    expect(api.scanFolder).toHaveBeenCalledTimes(1);
    expect(api.scanFolder).toHaveBeenCalledWith('/b', false);
    expect(ask).not.toHaveBeenCalled();
  });

  it('chapter titles follow the mode', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(scanRes());
    const titles = async (chapterTitles: LoadOptions['chapterTitles']) =>
      (await loadBook(['/b'], vi.fn(), opts({ chapterTitles })))?.chapters.map(
        (c) => c.title,
      );
    expect(await titles('id3')).toEqual(['T1', 'T1']);
    expect(await titles('numbered')).toEqual(['Глава 1', 'Глава 2']);
  });

  it('default sort orders the chapters and is stored; titles follow the final order', async () => {
    vi.mocked(api.scanFolder).mockResolvedValue(scanRes());
    const book = await loadBook(
      ['/b'],
      vi.fn(),
      opts({ defaultSort: 'name', chapterTitles: 'numbered' }),
    );
    expect(book?.sort).toEqual({ kind: 'name', direction: 'asc' });
    const rev = scanRes({
      audio: [audio('b.mp3'), audio('a.mp3')],
    });
    vi.mocked(api.scanFolder).mockResolvedValue(rev);
    const sorted = await loadBook(
      ['/b'],
      vi.fn(),
      opts({ defaultSort: 'name', chapterTitles: 'filename' }),
    );
    expect(sorted?.chapters.map((c) => c.title)).toEqual(['a', 'b']);
  });
});
