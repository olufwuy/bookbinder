import { invoke } from '@tauri-apps/api/core';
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
