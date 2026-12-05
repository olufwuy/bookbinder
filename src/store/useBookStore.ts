import { arrayMove } from '@dnd-kit/sortable';
import { create } from 'zustand';
import {
  ImportCancelled,
  loadBook,
  type Chapter,
  type SubfolderAnswer,
} from '../features/import/loadBook';
import {
  cancelConvert,
  checkOutput,
  convert,
  loadCover,
  onConvertDone,
  onConvertError,
  onConvertProgress,
  type Cover,
} from '../lib/api';
import i18n from '../i18n';
import { buildConvertJob, pickOutputFolder } from '../lib/convert';
import { runAfterFinish, unlockAudio } from '../lib/finish';
import { resolveAudio } from '../lib/settings';
import {
  sortChapters,
  type SortKind,
  type SortState,
} from '../lib/sortChapters';
import type { BookMetadata } from '../lib/metadata';
import { currentSettings } from './useSettingsStore';

export type { Chapter };

const emptyMetadata: BookMetadata = {
  title: '',
  author: '',
  narrator: '',
  year: '',
  genre: '',
  description: '',
};

export const totalDurationMs = (chapters: Chapter[]): number =>
  chapters.reduce(
    (sum, c) =>
      c.probe && !c.probe.error ? sum + (c.probe.durationMs ?? 0) : sum,
    0,
  );

/** Single source of truth for whether "Create" may run (button and hotkey). */
export const canCreateBook = (s: {
  screen: string;
  loading: boolean;
  checking: boolean;
  outputPath: string | null;
  chapters: Chapter[];
}): boolean =>
  s.screen === 'editor' &&
  !s.loading &&
  !s.checking &&
  !!s.outputPath &&
  s.chapters.length > 0 &&
  !hasBrokenFiles(s.chapters);

/** Bitrate and channels from the quality setting; `source` looks at the readable files. */
export const audioFor = (chapters: Chapter[]) =>
  resolveAudio(
    currentSettings().quality,
    chapters.flatMap((c) => (c.probe && !c.probe.error ? [c.probe] : [])),
  );

export const hasBrokenFiles = (chapters: Chapter[]): boolean =>
  chapters.some((c) => c.probe?.error);

export interface RemovedChapter {
  chapter: Chapter;
  index: number;
  /** Id of the previous neighbour, to restore the place in manual order. */
  prevId: string | null;
  /** Increases with every removal; lets the toast restart its timer. */
  seq: number;
}

interface BookState {
  /** Settings screen is shown over the current screen (never during conversion). */
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  screen: 'start' | 'editor' | 'convert' | 'done' | 'convertError';
  sourceFolder: string | null;
  chapters: Chapter[];
  metadata: BookMetadata;
  cover: Cover;
  coverPreview: string | null;
  /** Error of the last cover replacement; the old cover stays. */
  coverError: unknown;
  sort: SortState;
  /** The last removed chapter, available for undo. */
  removed: RemovedChapter | null;
  unsupported: string[];
  loading: boolean;
  emptyFolder: boolean;
  error: unknown;
  subfolderPrompt: boolean;
  /** Paths dropped on the editor, waiting for the "open new book?" confirmation. */
  confirmPaths: string[] | null;
  /** Full path of the future .m4b; null until suggested. */
  outputPath: string | null;
  /** True once the user picked the folder by hand. */
  outputFolderManual: boolean;
  percent: number;
  etaMs: number | null;
  /** Error shown on the editor after a failed pre-check. */
  createError: unknown;
  checking: boolean;
  /** Set when the target file exists: offers overwrite / alternative name. */
  overwritePrompt: { alternative: string } | null;
  /** Error of the failed conversion. */
  convertError: unknown;
  setOutputPath: (path: string) => void;
  chooseOutputFolder: () => Promise<void>;
  /** Pre-checks the target and starts the conversion (or asks about overwriting). */
  requestCreate: () => Promise<void>;
  /**
   * Starts the conversion; `path` overrides the target (alternative name),
   * `allowOverwrite` is true only after an explicit "Replace".
   */
  startConvert: (path?: string, allowOverwrite?: boolean) => Promise<void>;
  cancelOverwrite: () => void;
  /** Stops the conversion and returns to the editor with all edits. */
  cancelConversion: () => Promise<void>;
  backToEditor: () => void;
  openPaths: (paths: string[]) => Promise<void>;
  confirmOpen: () => Promise<void>;
  cancelConfirm: () => void;
  answerSubfolders: (answer: SubfolderAnswer) => void;
  setMetadata: (patch: Partial<BookMetadata>) => void;
  reorder: (activeId: string, overId: string) => void;
  removeChapter: (id: string) => RemovedChapter | null;
  undoRemove: () => void;
  /** Makes the removal final (toast closed). */
  dismissRemoved: () => void;
  renameChapter: (id: string, title: string) => void;
  setSort: (kind: SortKind) => void;
  toggleSortDirection: () => void;
  setCover: (cover: Cover, preview: string | null) => void;
  setCoverError: (error: unknown) => void;
  /** Loads an image as the new cover; on failure sets coverError and keeps the old one. */
  replaceCover: (path: string) => Promise<void>;
  reset: () => void;
}

const initial = {
  screen: 'start' as const,
  sourceFolder: null,
  chapters: [],
  metadata: emptyMetadata,
  cover: { kind: 'none' } as Cover,
  coverPreview: null,
  coverError: null as unknown,
  sort: { kind: 'natural', direction: 'asc' } as SortState,
  removed: null as RemovedChapter | null,
  unsupported: [],
  loading: false,
  emptyFolder: false,
  error: null,
  subfolderPrompt: false,
  confirmPaths: null as string[] | null,
  outputPath: null as string | null,
  outputFolderManual: false,
  percent: 0,
  etaMs: null as number | null,
  createError: null as unknown,
  checking: false,
  overwritePrompt: null as { alternative: string } | null,
  convertError: null as unknown,
};

let pendingAnswer: ((answer: SubfolderAnswer) => void) | null = null;
// Bumped by reset() and by every new load; a load result is applied only if it still matches.
let generation = 0;
// Bumped by every cover replacement; only the latest one is applied.
let coverGen = 0;
// Bumped by every conversion start/stop; stale event handlers are ignored.
let convertGen = 0;
let unlistenConvert: (() => void)[] = [];
const stopListening = () => {
  unlistenConvert.forEach((f) => f());
  unlistenConvert = [];
};

export const useBookStore = create<BookState>((set, get) => {
  const load = async (paths: string[]) => {
    const gen = ++generation;
    set({
      loading: true,
      emptyFolder: false,
      error: null,
      confirmPaths: null,
    });
    try {
      const settings = currentSettings();
      const book = await loadBook(
        paths,
        () =>
          new Promise<SubfolderAnswer>((resolve) => {
            pendingAnswer = resolve;
            set({ subfolderPrompt: true });
          }),
        {
          includeSubfolders: settings.includeSubfolders,
          chapterTitles: settings.chapterTitles,
          defaultSort: settings.defaultSort,
          chapterLabel: (n) => i18n.t('editor.chapterNumbered', { n }),
        },
      );
      if (gen !== generation) return;
      if (book) {
        convertGen++;
        stopListening();
        set({ ...initial, ...book, screen: 'editor' });
      } else set({ loading: false, emptyFolder: true });
    } catch (error) {
      if (gen !== generation) return;
      set({
        loading: false,
        subfolderPrompt: false,
        ...(error instanceof ImportCancelled ? {} : { error }),
      });
    }
  };

  return {
    ...initial,
    settingsOpen: false,

    openSettings: () => {
      const { screen } = get();
      if (screen !== 'convert') set({ settingsOpen: true });
    },

    closeSettings: () => set({ settingsOpen: false }),

    openPaths: async (paths) => {
      if (get().loading || paths.length === 0) return;
      if (get().screen === 'editor') set({ confirmPaths: paths });
      else await load(paths);
    },

    confirmOpen: async () => {
      const paths = get().confirmPaths;
      if (paths && !get().loading) await load(paths);
    },

    cancelConfirm: () => set({ confirmPaths: null }),

    answerSubfolders: (answer) => {
      pendingAnswer?.(answer);
      pendingAnswer = null;
      set({ subfolderPrompt: false });
    },

    setMetadata: (patch) =>
      set((s) => ({ metadata: { ...s.metadata, ...patch } })),

    reorder: (activeId, overId) =>
      set((s) => {
        const from = s.chapters.findIndex((c) => c.id === activeId);
        const to = s.chapters.findIndex((c) => c.id === overId);
        if (from < 0 || to < 0 || from === to) return {};
        return {
          chapters: arrayMove(s.chapters, from, to),
          sort: { ...s.sort, kind: 'manual' },
        };
      }),

    removeChapter: (id) => {
      const { chapters, removed } = get();
      const index = chapters.findIndex((c) => c.id === id);
      if (index < 0) return null;
      const info = {
        chapter: chapters[index],
        index,
        prevId: chapters[index - 1]?.id ?? null,
        seq: (removed?.seq ?? 0) + 1,
      };
      set({ chapters: chapters.filter((c) => c.id !== id), removed: info });
      return info;
    },

    undoRemove: () =>
      set((s) => {
        const r = s.removed;
        if (!r) return {};
        let chapters = [...s.chapters];
        const manual = s.sort.kind === 'manual';
        const prev =
          manual && r.prevId !== null
            ? chapters.findIndex((c) => c.id === r.prevId)
            : -1;
        const at =
          manual && r.prevId === null
            ? 0
            : prev >= 0
              ? prev + 1
              : Math.min(r.index, chapters.length);
        chapters.splice(at, 0, r.chapter);
        if (!manual) chapters = sortChapters(chapters, s.sort);
        return { chapters, removed: null };
      }),

    setOutputPath: (outputPath) => set({ outputPath }),

    chooseOutputFolder: async () => {
      const current = get().outputPath;
      if (!current) return;
      try {
        const next = await pickOutputFolder(current);
        if (next)
          set({
            outputPath: next,
            outputFolderManual: true,
            createError: null,
          });
      } catch (createError) {
        set({ createError });
      }
    },

    requestCreate: async () => {
      const s = get();
      const { outputPath } = s;
      if (!canCreateBook(s) || !outputPath) return;
      if (currentSettings().afterFinish === 'sound') unlockAudio();
      const gen = generation;
      set({ checking: true, createError: null });
      try {
        const check = await checkOutput(
          outputPath,
          totalDurationMs(s.chapters),
          audioFor(s.chapters).bitrateKbps,
        );
        if (gen !== generation) return;
        set({ checking: false });
        if (check.exists)
          set({ overwritePrompt: { alternative: check.alternative } });
        else await get().startConvert();
      } catch (createError) {
        if (gen === generation) set({ checking: false, createError });
      }
    },

    startConvert: async (path, allowOverwrite = false) => {
      const s = get();
      const outputPath = path ?? s.outputPath;
      if (!outputPath) return;
      const gen = ++convertGen;
      stopListening();
      set({
        screen: 'convert',
        outputPath,
        overwritePrompt: null,
        percent: 0,
        etaMs: null,
        convertError: null,
      });
      const fail = (convertError: unknown) => {
        stopListening();
        // The file appeared after the check: ask again instead of failing.
        if (
          (convertError as { code?: string } | null)?.code === 'output_exists'
        ) {
          set({ screen: 'editor' });
          void get().requestCreate();
          return;
        }
        set({ screen: 'convertError', convertError });
      };
      try {
        // Subscribe first so early events are not missed.
        const fns = await Promise.all([
          onConvertProgress((p) => {
            if (gen === convertGen) set({ percent: p.percent, etaMs: p.etaMs });
          }),
          onConvertDone((done) => {
            if (gen !== convertGen) return;
            stopListening();
            set({ screen: 'done', outputPath: done, percent: 100 });
            runAfterFinish(currentSettings().afterFinish, done);
          }),
          onConvertError((e) => {
            if (gen === convertGen) fail(e);
          }),
        ]);
        if (gen !== convertGen) {
          fns.forEach((f) => f());
          return;
        }
        unlistenConvert = fns;
        await convert(
          buildConvertJob(
            s.chapters,
            s.metadata,
            s.cover,
            outputPath,
            audioFor(s.chapters),
            allowOverwrite,
          ),
        );
      } catch (e) {
        if (gen === convertGen) fail(e);
      }
    },

    cancelOverwrite: () => set({ overwritePrompt: null }),

    cancelConversion: async () => {
      convertGen++;
      stopListening();
      set({ screen: 'editor', percent: 0, etaMs: null });
      try {
        await cancelConvert();
      } catch {
        // Nothing left to cancel.
      }
    },

    backToEditor: () => set({ screen: 'editor', convertError: null }),

    dismissRemoved: () => set({ removed: null }),

    renameChapter: (id, title) => {
      const clean = title.trim();
      if (!clean) return;
      set((s) => ({
        chapters: s.chapters.map((c) =>
          c.id === id ? { ...c, title: clean } : c,
        ),
      }));
    },

    setSort: (kind) =>
      set((s) => {
        if (kind === 'manual') return {};
        const sort = { ...s.sort, kind };
        return { sort, chapters: sortChapters(s.chapters, sort) };
      }),

    toggleSortDirection: () =>
      set((s) => {
        if (s.sort.kind === 'manual') return {};
        const sort: SortState = {
          ...s.sort,
          direction: s.sort.direction === 'asc' ? 'desc' : 'asc',
        };
        return { sort, chapters: sortChapters(s.chapters, sort) };
      }),

    setCover: (cover, preview) =>
      set({ cover, coverPreview: preview, coverError: null }),

    setCoverError: (coverError) => set({ coverError }),

    replaceCover: async (path) => {
      const gen = generation;
      const cg = ++coverGen;
      const current = () => gen === generation && cg === coverGen;
      const cover: Cover = { kind: 'image', path };
      try {
        const preview = await loadCover(cover);
        if (preview === null) throw { code: 'cover_load_failed', detail: path };
        if (current()) get().setCover(cover, preview);
      } catch (coverError) {
        if (current()) set({ coverError });
      }
    },

    reset: () => {
      generation++;
      convertGen++;
      stopListening();
      pendingAnswer?.('cancel');
      pendingAnswer = null;
      set({ ...initial });
    },
  };
});
