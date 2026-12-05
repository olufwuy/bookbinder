import { beforeEach, expect, it, vi } from 'vitest';
import { applyTheme } from './theme';

let matches = false;
let dark = false;
let listeners: Array<() => void> = [];

beforeEach(() => {
  matches = false;
  listeners = [];
  dark = false;
  vi.stubGlobal('document', {
    documentElement: {
      classList: { toggle: (_: string, on: boolean) => (dark = on) },
    },
  });
  vi.stubGlobal('window', {
    matchMedia: () => ({
      get matches() {
        return matches;
      },
      addEventListener: (_: string, l: () => void) => listeners.push(l),
      removeEventListener: (_: string, l: () => void) => {
        listeners = listeners.filter((x) => x !== l);
      },
    }),
  });
});

const isDark = () => dark;

it('system follows the OS; an explicit theme stops following', () => {
  applyTheme('system');
  matches = true;
  listeners.forEach((l) => l());
  expect(isDark()).toBe(true);
  applyTheme('light');
  expect(listeners).toHaveLength(0);
  expect(isDark()).toBe(false);
});

it('repeated system calls keep a single listener', () => {
  applyTheme('system');
  applyTheme('system');
  expect(listeners).toHaveLength(1);
});
