import type { ChapterTitleMode } from './metadata';
import type { SortKind } from './sortChapters';

export type Language = 'system' | 'en' | 'ru' | 'sl';
export type ThemeSetting = 'system' | 'light' | 'dark';
export type Quality = 'compact' | 'standard' | 'high' | 'source';
export type SubfolderMode = 'ask' | 'always' | 'never';
export type AfterFinish = 'nothing' | 'openFolder' | 'sound';
export type DefaultSort = Exclude<SortKind, 'manual'>;

/** Design Doc 7. */
export interface Settings {
  language: Language;
  theme: ThemeSetting;
  /** null = next to the source folder. */
  outputFolder: string | null;
  fileNameTemplate: string;
  quality: Quality;
  chapterTitles: ChapterTitleMode;
  defaultSort: DefaultSort;
  includeSubfolders: SubfolderMode;
  afterFinish: AfterFinish;
  preventSleep: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'system',
  theme: 'system',
  outputFolder: null,
  fileNameTemplate: '{author} - {title}',
  quality: 'standard',
  chapterTitles: 'filename',
  defaultSort: 'natural',
  includeSubfolders: 'ask',
  afterFinish: 'sound',
  preventSleep: true,
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

export const SETTING_OPTIONS = {
  language: ['system', 'en', 'ru', 'sl'],
  theme: ['system', 'light', 'dark'],
  quality: ['compact', 'standard', 'high', 'source'],
  chapterTitles: ['id3', 'filename', 'numbered'],
  defaultSort: ['natural', 'name', 'track', 'modified', 'duration'],
  includeSubfolders: ['ask', 'always', 'never'],
  afterFinish: ['nothing', 'openFolder', 'sound'],
} as const;

/** `/…`, `X:\…`, `X:/…` or `\\…` (UNC). */
const isAbsolutePath = (p: string): boolean =>
  /^(\/|\\\\|[A-Za-z]:[/\\])/.test(p);

/** Field-by-field validation of stored data: unknown or broken values fall back to defaults. */
export function validateSettings(raw: unknown): Settings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<
    string,
    unknown
  >;
  const d = DEFAULT_SETTINGS;
  const pick = <K extends keyof typeof SETTING_OPTIONS>(
    key: K,
  ): (typeof SETTING_OPTIONS)[K][number] => {
    const options: readonly unknown[] = SETTING_OPTIONS[key];
    return (options.includes(r[key]) ? r[key] : d[key]) as never;
  };
  const folder = r.outputFolder;
  const template = r.fileNameTemplate;
  return {
    language: pick('language'),
    theme: pick('theme'),
    outputFolder:
      typeof folder === 'string' && isAbsolutePath(folder)
        ? folder
        : d.outputFolder,
    fileNameTemplate:
      typeof template === 'string' && template.trim() !== ''
        ? template
        : d.fileNameTemplate,
    quality: pick('quality'),
    chapterTitles: pick('chapterTitles'),
    defaultSort: pick('defaultSort'),
    includeSubfolders: pick('includeSubfolders'),
    afterFinish: pick('afterFinish'),
    preventSleep:
      typeof r.preventSleep === 'boolean' ? r.preventSleep : d.preventSleep,
  };
}

export interface AudioParams {
  bitrateKbps: number;
  channels: 1 | 2;
}

/** Design Doc 6.3. `probes` are only used by the `source` preset. */
export function resolveAudio(
  quality: Quality,
  probes: { bitrateKbps: number | null; channels: number | null }[],
): AudioParams {
  switch (quality) {
    case 'compact':
      return { bitrateKbps: 48, channels: 1 };
    case 'standard':
      return { bitrateKbps: 64, channels: 1 };
    case 'high':
      return { bitrateKbps: 128, channels: 2 };
    case 'source': {
      const rates = probes.flatMap((p) => p.bitrateKbps ?? []);
      const chans = probes.flatMap((p) => p.channels ?? []);
      return {
        bitrateKbps: rates.length
          ? Math.min(192, Math.max(32, Math.round(Math.max(...rates))))
          : 128,
        channels: chans.length ? (Math.max(...chans) >= 2 ? 2 : 1) : 2,
      };
    }
  }
}
