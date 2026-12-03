import type { Chapter } from '../features/import/loadBook';
import { naturalCompare } from './naturalSort';

export type SortKind =
  'natural' | 'name' | 'track' | 'modified' | 'duration' | 'manual';
export type SortDirection = 'asc' | 'desc';
export interface SortState {
  kind: SortKind;
  direction: SortDirection;
}

const cp = (s: string): number[] =>
  Array.from(s).map((c) => c.codePointAt(0) ?? 0);

function cmpCodePoints(a: string, b: string): number {
  const x = cp(a);
  const y = cp(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

const strict = (a: string, b: string): number =>
  cmpCodePoints(a.toLowerCase(), b.toLowerCase()) || cmpCodePoints(a, b);

const byPath = (a: Chapter, b: Chapter): number =>
  naturalCompare(a.file.relPath, b.file.relPath);

const trackOf = (c: Chapter): number | null => c.probe?.tags.track ?? null;
const durationOf = (c: Chapter): number | null =>
  c.probe && !c.probe.error ? c.probe.durationMs : null;

/** Compares by an optional number; missing values always go last. */
function byOptional(
  value: (c: Chapter) => number | null,
  sign: number,
): (a: Chapter, b: Chapter) => number {
  return (a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) {
      if (x === y) return byPath(a, b);
      return x === null ? 1 : -1;
    }
    return sign * (x - y) || byPath(a, b);
  };
}

/** Returns a sorted copy (stable). 'manual' keeps the order as is. */
export function sortChapters(
  chapters: Chapter[],
  { kind, direction }: SortState,
): Chapter[] {
  const sign = direction === 'desc' ? -1 : 1;
  let cmp: (a: Chapter, b: Chapter) => number;
  switch (kind) {
    case 'natural':
      cmp = (a, b) => sign * byPath(a, b);
      break;
    case 'name':
      cmp = (a, b) => sign * strict(a.file.relPath, b.file.relPath);
      break;
    case 'track':
      cmp = byOptional(trackOf, sign);
      break;
    case 'modified':
      cmp = byOptional((c) => c.file.modifiedMs, sign);
      break;
    case 'duration':
      cmp = byOptional(durationOf, sign);
      break;
    case 'manual':
      return [...chapters];
  }
  return [...chapters].sort(cmp);
}
