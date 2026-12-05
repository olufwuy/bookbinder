import type { ThemeSetting } from './settings';

// At most one OS-theme listener exists at any time.
let unsubscribe: (() => void) | null = null;

/** Applies the theme to the `dark` class of <html>; `system` follows the OS live. Replaces any earlier call. */
export function applyTheme(theme: ThemeSetting): void {
  unsubscribe?.();
  unsubscribe = null;
  const root = document.documentElement;
  if (theme !== 'system') {
    root.classList.toggle('dark', theme === 'dark');
    return;
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = () => root.classList.toggle('dark', mq.matches);
  apply();
  mq.addEventListener('change', apply);
  unsubscribe = () => mq.removeEventListener('change', apply);
}
