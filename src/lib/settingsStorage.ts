import { load, type Store } from '@tauri-apps/plugin-store';
import { validateSettings, type Settings } from './settings';

let store: Promise<Store> | null = null;
const FILE = 'settings.json';
// A corrupt file makes load() fail: start over with an empty store (the file is rewritten on the first save).
const open = () =>
  (store ??= load(FILE, { autoSave: true }).catch(() =>
    load(FILE, { autoSave: true, defaults: {}, createNew: true }),
  ));

/** Reads saved settings. Outside Tauri (or on any failure) returns defaults. */
export async function loadSettings(): Promise<Settings> {
  try {
    const entries = await (await open()).entries<unknown>();
    return validateSettings(Object.fromEntries(entries));
  } catch {
    store = null;
    return validateSettings(null);
  }
}

/** Saves changed keys; a failure only means the value is not remembered (memory only). */
export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  try {
    const s = await open();
    for (const [k, v] of Object.entries(patch)) await s.set(k, v);
  } catch {
    store = null;
  }
}
