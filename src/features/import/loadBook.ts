import { basename, dirname } from '@tauri-apps/api/path';
import {
  loadCover,
  pickCover,
  probeFiles,
  scanFiles,
  scanFolder,
  type AudioFile,
  type Cover,
  type ProbeResult,
  type ScanResult,
} from '../../lib/api';
import { isAppError } from '../../lib/errors';
import {
  autoMetadata,
  chapterTitle,
  type BookMetadata,
} from '../../lib/metadata';

export interface Chapter {
  id: string;
  file: AudioFile;
  probe: ProbeResult | null;
  title: string;
}

export interface LoadedBook {
  sourceFolder: string;
  chapters: Chapter[];
  metadata: BookMetadata;
  cover: Cover;
  coverPreview: string | null;
  unsupported: string[];
}

export type SubfolderAnswer = 'yes' | 'no' | 'cancel';

/** Thrown by loadBook when the user cancels the import. */
export class ImportCancelled extends Error {
  constructor() {
    super('import cancelled');
  }
}

async function scan(
  paths: string[],
  askSubfolders: () => Promise<SubfolderAnswer>,
): Promise<{ result: ScanResult; folder: string | null }> {
  if (paths.length === 1) {
    // A single path is a folder unless the backend says otherwise.
    try {
      let result = await scanFolder(paths[0], false);
      if (result.hasSubfolders) {
        const answer = await askSubfolders();
        if (answer === 'cancel') throw new ImportCancelled();
        if (answer === 'yes') result = await scanFolder(paths[0], true);
      }
      return { result, folder: paths[0] };
    } catch (e) {
      if (!(isAppError(e) && e.code === 'folder_not_found')) throw e;
    }
  }
  return { result: await scanFiles(paths), folder: null };
}

/** Scans, probes and prepares a book. Returns null when there are no mp3 files. */
export async function loadBook(
  paths: string[],
  askSubfolders: () => Promise<SubfolderAnswer>,
): Promise<LoadedBook | null> {
  const { result, folder } = await scan(paths, askSubfolders);
  if (result.audio.length === 0) return null;

  const probes = await probeFiles(result.audio.map((a) => a.path));
  const first = result.audio[0];
  const cover = await pickCover(
    result.images,
    first.path,
    probes[0]?.hasEmbeddedCover ?? false,
  );
  // The cover is optional: a failed preview must not break the import.
  const coverPreview =
    cover.kind === 'none' ? null : await loadCover(cover).catch(() => null);

  const sourceFolder = folder ?? (await dirname(first.path));
  const metadata = autoMetadata(
    probes.map((p) => p.tags),
    (await basename(sourceFolder).catch(() => '')) ?? '',
  );
  const chapters = result.audio.map((file, i) => ({
    id: file.path,
    file,
    probe: probes[i] ?? null,
    title: chapterTitle(
      'filename',
      file,
      probes[i]?.tags.title ?? null,
      i,
      String,
    ),
  }));

  return {
    sourceFolder,
    chapters,
    metadata,
    cover,
    coverPreview,
    unsupported: result.unsupported,
  };
}
