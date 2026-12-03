import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ImportCancelled,
  loadBook,
  type Chapter,
  type LoadedBook,
} from '../features/import/loadBook';
import { hasBrokenFiles, totalDurationMs, useBookStore } from './useBookStore';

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
