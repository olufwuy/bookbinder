import { getCurrentWebview } from '@tauri-apps/api/webview';
import { useEffect, useState } from 'react';

/** Whole-window drag&drop. Returns true while something is dragged over the window. */
export function useWindowDrop(onDrop: (paths: string[]) => void): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    try {
      void getCurrentWebview()
        .onDragDropEvent((event) => {
          const p = event.payload;
          if (p.type === 'enter' || p.type === 'over') setDragging(true);
          else setDragging(false);
          if (p.type === 'drop') onDrop(p.paths);
        })
        .then((fn) => {
          if (cancelled) fn();
          else unlisten = fn;
        })
        .catch(() => {
          // Subscription failed: no drag&drop.
        });
    } catch {
      // Not running inside Tauri (plain browser): no drag&drop.
    }
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [onDrop]);

  return dragging;
}
