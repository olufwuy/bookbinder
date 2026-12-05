import { describe, expect, it, vi } from 'vitest';
import type { Chapter } from '../features/import/loadBook';
import { applySuggestion, buildConvertJob } from './convert';

vi.mock('@tauri-apps/api/path', () => ({
  basename: async (p: string) => p.split('/').pop(),
  dirname: async (p: string) => p.split('/').slice(0, -1).join('/'),
  join: async (...p: string[]) => p.join('/'),
}));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }));

const ch = (path: string, title: string, durationMs: number | null): Chapter =>
  ({
    id: path,
    title,
    file: { path },
    probe: { durationMs },
  }) as unknown as Chapter;

describe('buildConvertJob', () => {
  it('keeps order, titles and durations', () => {
    const meta = {
      title: 'T',
      author: 'A',
      narrator: '',
      year: '',
      genre: '',
      description: '',
    };
    const job = buildConvertJob(
      [ch('/b/2.mp3', 'Две & «ё»', 2000), ch('/b/1.mp3', 'One', null)],
      meta,
      { kind: 'none' },
      '/out/A - T.m4b',
      { bitrateKbps: 64, channels: 1 },
    );
    expect(job.chapters).toEqual([
      { path: '/b/2.mp3', title: 'Две & «ё»', durationMs: 2000 },
      { path: '/b/1.mp3', title: 'One', durationMs: 0 },
    ]);
    expect(job.outputPath).toBe('/out/A - T.m4b');
    expect(job.metadata).toEqual(meta);
    expect(job.allowOverwrite).toBe(false);
    expect(job).toMatchObject({ bitrateKbps: 64, channels: 1 });
    expect(job).not.toHaveProperty('preset');
    expect(
      buildConvertJob(
        [],
        meta,
        { kind: 'none' },
        '/o.m4b',
        { bitrateKbps: 64, channels: 1 },
        true,
      ).allowOverwrite,
    ).toBe(true);
  });
});

describe('applySuggestion', () => {
  it('uses the suggestion until the folder is chosen by hand', async () => {
    expect(await applySuggestion('/d/A - T.m4b', '/x/old.m4b', false)).toBe(
      '/d/A - T.m4b',
    );
    expect(await applySuggestion('/d/A - T.m4b', null, true)).toBe(
      '/d/A - T.m4b',
    );
  });
  it('keeps the manual folder and takes only the new name', async () => {
    expect(await applySuggestion('/d/B - U.m4b', '/x/A - T.m4b', true)).toBe(
      '/x/B - U.m4b',
    );
  });
});
