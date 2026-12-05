import { open } from '@tauri-apps/plugin-dialog';
import { useEffect } from 'react';
import { focusAfterRemove } from '../../lib/focus';
import { isMac } from '../../lib/platform';
import { useBookStore } from '../../store/useBookStore';

const isField = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

// Set while the folder dialog is open, so a repeated Cmd+O does not open a second one.
let dialogOpen = false;

/**
 * Global hotkeys (Design Doc 8): Cmd/Ctrl+O open folder, Cmd/Ctrl+, settings,
 * Delete/Backspace remove the focused chapter. Cmd/Ctrl+Enter create book.
 */
export function useHotkeys(): void {
  useEffect(() => {
    const mac = isMac();
    const onKey = (e: KeyboardEvent) => {
      const s = useBookStore.getState();
      const modal =
        s.subfolderPrompt || s.confirmPaths !== null || s.overwritePrompt;
      if (modal || e.isComposing) return;
      // `e.code` is layout independent (on a Russian layout `e.key` for O is 'щ').
      const mod = (mac ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey;
      const busy = s.screen === 'convert' || s.screen === 'convertError';

      if (mod && e.code === 'Comma' && !s.settingsOpen) {
        e.preventDefault();
        s.openSettings();
      } else if (
        mod &&
        e.code === 'KeyO' &&
        !dialogOpen &&
        !s.settingsOpen &&
        !busy &&
        !s.loading
      ) {
        e.preventDefault();
        dialogOpen = true;
        void open({ directory: true, multiple: false })
          .then((dir) => (typeof dir === 'string' ? s.openPaths([dir]) : null))
          .catch(() => undefined)
          .finally(() => {
            dialogOpen = false;
          });
      } else if (
        mod &&
        (e.code === 'Enter' || e.code === 'NumpadEnter') &&
        s.screen === 'editor' &&
        !s.settingsOpen
      ) {
        e.preventDefault();
        void s.requestCreate();
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !s.settingsOpen &&
        s.screen === 'editor' &&
        !isField(e.target) &&
        e.target instanceof HTMLElement &&
        e.target.matches('li[data-id]')
      ) {
        e.preventDefault();
        focusAfterRemove(e.target);
        s.removeChapter(e.target.dataset.id ?? '');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
