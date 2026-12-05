import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ImportCancelled,
  loadBook,
  type Chapter,
  type LoadedBook,
} from '../features/import/loadBook';
import { loadCover } from '../lib/api';
import { DEFAULT_SETTINGS } from '../lib/settings';
import { useSettingsStore } from './useSettingsStore';
import { hasBrokenFiles, totalDurationMs, useBookStore } from './useBookStore';

vi.mock('../lib/api', () => ({ loadCover: vi.fn() }));

vi.mock('../features/import/loadBook', async (orig) => ({
  ...(await orig<typeof import('../features/import/loadBook')>()),
  loadBook: vi.fn(),
}));

const ch = (durationMs: number | null, broken = false): Chapter => ({
  id: String(Math.random()),
  title: 't',
  file: { path: 'p', relPath: 'p', name: 'p', size: 0, modifiedMs: 0 },
  probe: {
    path: 'p',
    durationMs,
    hasEmbeddedCover: false,
    bitrateKbps: null,
    channels: null,
    tags: {} as never,
    error: broken ? { code: 'probe_failed', detail: '' } : null,
  },
});

describe('derived', () => {
  it('sums durations without broken files', () => {
    expect(totalDurationMs([ch(1000), ch(2000, true), ch(null), ch(500)])).toBe(
      1500,
    );
  });
  it('detects broken files', () => {
    expect(hasBrokenFiles([ch(1)])).toBe(false);
    expect(hasBrokenFiles([ch(1), ch(null, true)])).toBe(true);
  });
});

describe('store loading', () => {
  const book = (): LoadedBook => ({
    sourceFolder: '/b',
    chapters: [ch(1)],
    metadata: { ...useBookStore.getState().metadata, title: 'B' },
    cover: { kind: 'none' },
    coverPreview: null,
    unsupported: [],
    sort: { kind: 'natural', direction: 'asc' },
  });
  beforeEach(() => {
    vi.resetAllMocks();
    useBookStore.getState().reset();
  });

  it('reset during loading discards the result', async () => {
    let finish!: (b: LoadedBook) => void;
    vi.mocked(loadBook).mockReturnValue(
      new Promise<LoadedBook>((r) => (finish = r)),
    );
    const p = useBookStore.getState().openPaths(['/b']);
    useBookStore.getState().reset();
    finish(book());
    await p;
    expect(useBookStore.getState().screen).toBe('start');
    expect(useBookStore.getState().loading).toBe(false);
  });

  it('reset cancels a pending subfolder question', async () => {
    let answer: Promise<string> | undefined;
    vi.mocked(loadBook).mockImplementation((_p, ask) => {
      answer = ask();
      return answer.then(() => null);
    });
    void useBookStore.getState().openPaths(['/b']);
    expect(useBookStore.getState().subfolderPrompt).toBe(true);
    useBookStore.getState().reset();
    expect(await answer).toBe('cancel');
    expect(useBookStore.getState().subfolderPrompt).toBe(false);
  });

  it('cancel keeps the state and shows no error', async () => {
    vi.mocked(loadBook).mockRejectedValue(new ImportCancelled());
    await useBookStore.getState().openPaths(['/b']);
    expect(useBookStore.getState()).toMatchObject({
      loading: false,
      error: null,
      screen: 'start',
    });
  });

  it('drop on the editor asks for confirmation, failure keeps the book', async () => {
    vi.mocked(loadBook).mockResolvedValueOnce(book());
    await useBookStore.getState().openPaths(['/b']);
    expect(useBookStore.getState().screen).toBe('editor');

    await useBookStore.getState().openPaths(['/c']);
    expect(useBookStore.getState().confirmPaths).toEqual(['/c']);
    expect(loadBook).toHaveBeenCalledTimes(1);

    vi.mocked(loadBook).mockRejectedValueOnce({ code: 'x', detail: '' });
    await useBookStore.getState().confirmOpen();
    const s = useBookStore.getState();
    expect(s.screen).toBe('editor');
    expect(s.chapters).toHaveLength(1);
    expect(s.error).toBeTruthy();
    expect(s.confirmPaths).toBeNull();
  });
});

describe('settings at load', () => {
  it('passes the import settings to loadBook and takes the sort from the book', async () => {
    vi.resetAllMocks();
    useBookStore.getState().reset();
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      includeSubfolders: 'always',
      chapterTitles: 'numbered',
      defaultSort: 'duration',
    });
    vi.mocked(loadBook).mockResolvedValue({
      sourceFolder: '/b',
      chapters: [ch(1)],
      metadata: { ...useBookStore.getState().metadata },
      cover: { kind: 'none' },
      coverPreview: null,
      unsupported: [],
      sort: { kind: 'duration', direction: 'asc' },
    });
    await useBookStore.getState().openPaths(['/b']);
    const opts = vi.mocked(loadBook).mock.calls[0][2];
    expect(opts).toMatchObject({
      includeSubfolders: 'always',
      chapterTitles: 'numbered',
      defaultSort: 'duration',
    });
    expect(useBookStore.getState().sort.kind).toBe('duration');
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  });
});

describe('chapter editing', () => {
  const named = (id: string): Chapter => ({
    ...ch(1000),
    id,
    title: id,
    file: { path: id, relPath: id, name: id, size: 0, modifiedMs: 0 },
  });
  const order = () => useBookStore.getState().chapters.map((c) => c.id);
  const st = () => useBookStore.getState();
  beforeEach(() => {
    vi.resetAllMocks();
    st().reset();
    useBookStore.setState({
      chapters: ['1', '10', '2', '3'].map(named),
      sort: { kind: 'manual', direction: 'asc' },
    });
  });

  it('reorder makes the order manual', () => {
    st().reorder('3', '1');
    expect(order()).toEqual(['3', '1', '10', '2']);
    expect(st().sort.kind).toBe('manual');
  });

  it('remove + undo restores the position', () => {
    st().removeChapter('10');
    expect(order()).toEqual(['1', '2', '3']);
    st().undoRemove();
    expect(order()).toEqual(['1', '10', '2', '3']);
    expect(st().removed).toBeNull();
  });

  it('undo after a sort change re-sorts', () => {
    st().removeChapter('10');
    st().setSort('name');
    st().undoRemove();
    expect(order()).toEqual(['1', '10', '2', '3']);
  });

  it('undo in manual mode goes after the previous neighbour', () => {
    st().removeChapter('2');
    st().reorder('3', '1');
    expect(order()).toEqual(['3', '1', '10']);
    st().undoRemove();
    expect(order()).toEqual(['3', '1', '10', '2']);
  });

  it('undo falls back to the index when the neighbour is gone', () => {
    st().removeChapter('2');
    useBookStore.setState((s) => ({
      chapters: s.chapters.filter((c) => c.id !== '10'),
    }));
    st().undoRemove();
    expect(order()).toEqual(['1', '3', '2']);
  });

  it('second removal finalizes the first', () => {
    st().removeChapter('1');
    st().removeChapter('2');
    st().undoRemove();
    expect(order()).toEqual(['10', '2', '3']);
  });

  it('rename ignores empty titles', () => {
    st().renameChapter('1', '  New ');
    expect(st().chapters[0].title).toBe('New');
    st().renameChapter('1', '   ');
    expect(st().chapters[0].title).toBe('New');
  });

  it('changing the sort re-sorts; direction flips; manual is not selectable', () => {
    st().setSort('name');
    expect(order()).toEqual(['1', '10', '2', '3']);
    st().toggleSortDirection();
    expect(order()).toEqual(['3', '2', '10', '1']);
    st().setSort('natural');
    expect(order()).toEqual(['10', '3', '2', '1']);
    st().reorder('1', '10');
    st().setSort('manual');
    expect(st().sort.kind).toBe('manual');
    const before = order();
    st().toggleSortDirection();
    expect(order()).toEqual(before);
  });

  it('replaceCover sets the cover; failure keeps the old one', async () => {
    vi.mocked(loadCover).mockResolvedValueOnce('data:a');
    await st().replaceCover('/a.png');
    expect(st()).toMatchObject({
      cover: { kind: 'image', path: '/a.png' },
      coverPreview: 'data:a',
    });
    vi.mocked(loadCover).mockRejectedValueOnce({ code: 'x', detail: '' });
    await st().replaceCover('/b.png');
    expect(st().coverPreview).toBe('data:a');
    expect(st().coverError).toBeTruthy();
  });

  it('only the last cover replacement wins', async () => {
    let resolveFirst: (v: string) => void = () => {};
    vi.mocked(loadCover)
      .mockReturnValueOnce(new Promise((r) => (resolveFirst = r)))
      .mockResolvedValueOnce('data:second');
    const first = st().replaceCover('/1.png');
    await st().replaceCover('/2.png');
    resolveFirst('data:first');
    await first;
    expect(st().coverPreview).toBe('data:second');
    expect(st().cover).toMatchObject({ path: '/2.png' });
  });
});
