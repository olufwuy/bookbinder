import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRow } from '../../lib/focus';
import { useBookStore } from '../../store/useBookStore';

const TIMEOUT_MS = 5000;

// Mounted only while a removal can be undone, so hover/focus state starts fresh.
function Toast({ seq }: { seq: number }) {
  const { t } = useTranslation();
  const dismiss = useBookStore((s) => s.dismissRemoved);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  const undo = () => {
    const id = useBookStore.getState().removed?.chapter.id;
    useBookStore.getState().undoRemove();
    if (id) focusRow(id);
  };

  // Restarts with the full timeout on a new removal or when the pause ends.
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(dismiss, TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [seq, paused, dismiss]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || e.shiftKey || e.altKey) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      const el = e.target;
      if (
        el instanceof HTMLElement &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.isContentEditable)
      )
        return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="pointer-events-auto flex items-center gap-4 rounded-xl bg-fg px-4 py-2 text-bg shadow-lg"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <span>{t('editor.removed')}</span>
      <button
        type="button"
        data-undo
        className="rounded px-2 py-1 font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onClick={undo}
      >
        {t('editor.undo')}
      </button>
    </div>
  );
}

function UndoToast() {
  const seq = useBookStore((s) => s.removed?.seq ?? null);
  // The live region stays mounted so the message is announced when it appears.
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-30 flex justify-center"
    >
      {seq !== null && <Toast seq={seq} />}
    </div>
  );
}

export default UndoToast;
