import { create } from 'zustand';
import {
  ImportCancelled,
  loadBook,
  type Chapter,
  type SubfolderAnswer,
} from '../features/import/loadBook';
import type { Cover } from '../lib/api';
import type { BookMetadata } from '../lib/metadata';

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

export const hasBrokenFiles = (chapters: Chapter[]): boolean =>
  chapters.some((c) => c.probe?.error);

interface BookState {
  screen: 'start' | 'editor';
  sourceFolder: string | null;
  chapters: Chapter[];
  metadata: BookMetadata;
  cover: Cover;
  coverPreview: string | null;
  unsupported: string[];
  loading: boolean;
  emptyFolder: boolean;
  error: unknown;
  subfolderPrompt: boolean;
  /** Paths dropped on the editor, waiting for the "open new book?" confirmation. */
  confirmPaths: string[] | null;
  openPaths: (paths: string[]) => Promise<void>;
  confirmOpen: () => Promise<void>;
  cancelConfirm: () => void;
  answerSubfolders: (answer: SubfolderAnswer) => void;
  setMetadata: (patch: Partial<BookMetadata>) => void;
  reset: () => void;
}

const initial = {
  screen: 'start' as const,
  sourceFolder: null,
  chapters: [],
  metadata: emptyMetadata,
  cover: { kind: 'none' } as Cover,
  coverPreview: null,
  unsupported: [],
  loading: false,
  emptyFolder: false,
  error: null,
  subfolderPrompt: false,
  confirmPaths: null as string[] | null,
};

let pendingAnswer: ((answer: SubfolderAnswer) => void) | null = null;
// Bumped by reset() and by every new load; a load result is applied only if it still matches.
let generation = 0;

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
      const book = await loadBook(
        paths,
        () =>
          new Promise<SubfolderAnswer>((resolve) => {
            pendingAnswer = resolve;
            set({ subfolderPrompt: true });
          }),
      );
      if (gen !== generation) return;
      if (book) set({ ...initial, ...book, screen: 'editor' });
      else set({ loading: false, emptyFolder: true });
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

    reset: () => {
      generation++;
      pendingAnswer?.('cancel');
      pendingAnswer = null;
      set({ ...initial });
    },
  };
});
