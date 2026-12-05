import { basename, dirname, join } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import type { Chapter } from '../features/import/loadBook';
import type { ConvertJob, Cover } from './api';
import type { AudioParams } from './settings';
import type { BookMetadata } from './metadata';

export function buildConvertJob(
  chapters: Chapter[],
  metadata: BookMetadata,
  cover: Cover,
  outputPath: string,
  audio: AudioParams,
  allowOverwrite = false,
): ConvertJob {
  return {
    chapters: chapters.map((c) => ({
      path: c.file.path,
      durationMs: c.probe?.durationMs ?? 0,
      title: c.title,
    })),
    metadata: { ...metadata },
    cover,
    outputPath,
    ...audio,
    allowOverwrite,
  };
}

/**
 * Applies a suggested path: with a manually chosen folder only the file name
 * of the suggestion is used.
 */
export async function applySuggestion(
  suggested: string,
  currentPath: string | null,
  manualFolder: boolean,
): Promise<string> {
  if (!manualFolder || !currentPath) return suggested;
  return join(await dirname(currentPath), await basename(suggested));
}

/** Folder picker; returns the new full path (chosen folder + current file name) or null. */
export async function pickOutputFolder(
  currentPath: string,
): Promise<string | null> {
  const dir = await open({
    directory: true,
    multiple: false,
    defaultPath: await dirname(currentPath),
  });
  return typeof dir === 'string'
    ? join(dir, await basename(currentPath))
    : null;
}
