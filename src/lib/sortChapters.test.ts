import { describe, expect, it } from 'vitest';
import type { Chapter } from '../features/import/loadBook';
import { sortChapters, type SortKind } from './sortChapters';

const ch = (
  relPath: string,
  o: {
    track?: number;
    mod?: number;
    dur?: number | null;
    broken?: boolean;
  } = {},
): Chapter => ({
  id: relPath,
  title: relPath,
  file: {
    path: relPath,
    relPath,
    name: relPath,
    size: 0,
    modifiedMs: o.mod ?? 0,
  },
  probe: {
    path: relPath,
    durationMs: o.dur === undefined ? 1000 : o.dur,
    hasEmbeddedCover: false,
    bitrateKbps: null,
    channels: null,
    tags: { track: o.track ?? null } as never,
    error: o.broken ? { code: 'probe_failed', detail: '' } : null,
  },
});
const ids = (
  kind: SortKind,
  list: Chapter[],
  direction: 'asc' | 'desc' = 'asc',
) => sortChapters(list, { kind, direction }).map((c) => c.id);

describe('sortChapters', () => {
  it('natural', () => {
    const l = [ch('10.mp3'), ch('2.mp3'), ch('1.mp3')];
    expect(ids('natural', l)).toEqual(['1.mp3', '2.mp3', '10.mp3']);
    expect(ids('natural', l, 'desc')).toEqual(['10.mp3', '2.mp3', '1.mp3']);
  });
  it('name is strict: 10 before 2, case-insensitive, ties by raw string', () => {
    expect(ids('name', [ch('2'), ch('10'), ch('b'), ch('A'), ch('a')])).toEqual(
      ['10', '2', 'A', 'a', 'b'],
    );
  });
  it('track puts missing last in both directions, ties natural', () => {
    const l = [
      ch('a', {}),
      ch('c', { track: 2 }),
      ch('b', { track: 2 }),
      ch('d', { track: 1 }),
    ];
    expect(ids('track', l)).toEqual(['d', 'b', 'c', 'a']);
    expect(ids('track', l, 'desc')).toEqual(['b', 'c', 'd', 'a']);
  });
  it('modified, ties natural', () => {
    const l = [ch('b', { mod: 5 }), ch('a', { mod: 5 }), ch('c', { mod: 1 })];
    expect(ids('modified', l)).toEqual(['c', 'a', 'b']);
    expect(ids('modified', l, 'desc')).toEqual(['a', 'b', 'c']);
  });
  it('duration puts broken and unknown last in both directions', () => {
    const l = [
      ch('x', { dur: null, broken: true }),
      ch('a', { dur: 300 }),
      ch('b', { dur: 100 }),
      ch('y', { dur: 50, broken: true }),
    ];
    expect(ids('duration', l)).toEqual(['b', 'a', 'x', 'y']);
    expect(ids('duration', l, 'desc')).toEqual(['a', 'b', 'x', 'y']);
  });
  it('manual keeps order and does not mutate input', () => {
    const l = [ch('b'), ch('a')];
    expect(ids('manual', l)).toEqual(['b', 'a']);
    ids('natural', l);
    expect(l.map((c) => c.id)).toEqual(['b', 'a']);
  });
});
