import { getCurrentWebview } from '@tauri-apps/api/webview';
import { useEffect, useRef, useState } from 'react';

/** Whole-window drag&drop. Returns the dragged paths while something is over the window, else null. */
export function useWindowDrop(
  onDrop: (paths: string[]) => void,
): string[] | null {
  const [dragging, setDragging] = useState<string[] | null>(null);
  // Kept in a ref so the subscription is not recreated when the callback changes.
  const dropRef = useRef(onDrop);
  useEffect(() => {
    dropRef.current = onDrop;
  });

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    try {
      void getCurrentWebview()
        .onDragDropEvent((event) => {
          const p = event.payload;
          // 'over' carries no paths: keep those from 'enter'.
          if (p.type === 'enter') setDragging(p.paths);
          else if (p.type === 'over') setDragging((d) => d ?? []);
          else setDragging(null);
          if (p.type === 'drop') dropRef.current(p.paths);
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
  }, []);

  return dragging;
}
