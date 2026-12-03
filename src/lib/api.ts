import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { AppError } from './errors';

export type { AppError };

export interface AudioFile {
  path: string;
  relPath: string;
  name: string;
  size: number;
  modifiedMs: number;
}
export interface ImageFile {
  path: string;
  relPath: string;
  name: string;
  width: number | null;
  height: number | null;
}
export interface ScanResult {
  audio: AudioFile[];
  images: ImageFile[];
  unsupported: string[];
  ignoredCount: number;
  hasSubfolders: boolean;
}
export interface Tags {
  title: string | null;
  artist: string | null;
  albumArtist: string | null;
  album: string | null;
  composer: string | null;
  genre: string | null;
  year: string | null;
  track: number | null;
}
export interface ProbeResult {
  path: string;
  durationMs: number | null;
  tags: Tags;
  hasEmbeddedCover: boolean;
  error: AppError | null;
}
export type Cover =
  | { kind: 'image'; path: string }
  | { kind: 'embedded'; path: string }
  | { kind: 'none' };

export const scanFolder = (path: string, includeSubfolders: boolean) =>
  invoke<ScanResult>('scan_folder', { path, includeSubfolders });

export const scanFiles = (paths: string[]) =>
  invoke<ScanResult>('scan_files', { paths });

export const probeFiles = (paths: string[]) =>
  invoke<ProbeResult[]>('probe_files', { paths });

export const pickCover = (
  images: ImageFile[],
  firstAudio: string | null,
  firstAudioHasCover: boolean,
) => invoke<Cover>('pick_cover', { images, firstAudio, firstAudioHasCover });

export const loadCover = (cover: Cover) =>
  invoke<string | null>('load_cover', { cover });

export type Preset = 'compact' | 'standard' | 'high';
/** Quality preset; becomes a setting in phase 7. */
export const DEFAULT_PRESET: Preset = 'standard';

export interface ConvertJob {
  chapters: { path: string; durationMs: number; title: string }[];
  metadata: {
    title: string;
    author: string;
    narrator: string;
    year: string;
    genre: string;
    description: string;
  };
  cover: Cover;
  outputPath: string;
  preset: Preset;
  allowOverwrite: boolean;
}
export interface OutputCheck {
  exists: boolean;
  alternative: string;
}
export interface ConvertProgress {
  percent: number;
  elapsedMs: number;
  etaMs: number | null;
}

export const suggestOutputPath = (
  sourceFolder: string,
  author: string,
  title: string,
) => invoke<string>('suggest_output_path', { sourceFolder, author, title });

export const checkOutput = (
  path: string,
  totalDurationMs: number,
  preset: Preset,
) => invoke<OutputCheck>('check_output', { path, totalDurationMs, preset });

export const convert = (job: ConvertJob) => invoke<void>('convert', { job });

export const cancelConvert = () => invoke<void>('cancel_convert');

export const revealInFolder = (path: string) =>
  invoke<void>('reveal_in_folder', { path });

export const onConvertProgress = (cb: (p: ConvertProgress) => void) =>
  listen<ConvertProgress>('convert://progress', (e) => cb(e.payload));
export const onConvertDone = (cb: (outputPath: string) => void) =>
  listen<{ outputPath: string }>('convert://done', (e) =>
    cb(e.payload.outputPath),
  );
export const onConvertError = (cb: (error: AppError) => void) =>
  listen<AppError>('convert://error', (e) => cb(e.payload));
