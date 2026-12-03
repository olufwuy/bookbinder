import type { Tags } from './api';

export interface BookMetadata {
  title: string;
  author: string;
  narrator: string;
  year: string;
  genre: string;
  description: string;
}

export type ChapterTitleMode = 'id3' | 'filename' | 'numbered';

const firstNonEmpty = (values: (string | null | undefined)[]): string =>
  values.map((v) => v?.trim() ?? '').find((v) => v !== '') ?? '';

/** Design Doc 5.3. `folderName` is the fallback book title. */
export function autoMetadata(tags: Tags[], folderName: string): BookMetadata {
  return {
    title: firstNonEmpty([...tags.map((t) => t.album), folderName]),
    author: firstNonEmpty(
      tags.map((t) => firstNonEmpty([t.artist, t.albumArtist])),
    ),
    narrator: firstNonEmpty(tags.map((t) => t.composer)),
    year: firstNonEmpty(tags.map((t) => t.year)),
    genre: 'Audiobook',
    description: '',
  };
}

/** File name without extension. Leading numbers are kept: they tell same-named chapters apart. */
export function titleFromFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Default chapter title. `index` is 0-based. `chapterLabel` is the localized
 * "Chapter N" text for the `numbered` mode.
 */
export function chapterTitle(
  mode: ChapterTitleMode,
  file: { name: string },
  id3Title: string | null,
  index: number,
  chapterLabel: (n: number) => string,
): string {
  if (mode === 'numbered') return chapterLabel(index + 1);
  if (mode === 'id3' && id3Title?.trim()) return id3Title.trim();
  return titleFromFileName(file.name);
}
