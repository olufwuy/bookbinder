import { create } from 'zustand';
import {
  DEFAULT_SETTINGS,
  validateSettings,
  type Settings,
} from '../lib/settings';
import { loadSettings, saveSettings } from '../lib/settingsStorage';

const INIT_TIMEOUT_MS = 2000;

interface SettingsState extends Settings {
  /** False until the saved settings are read (defaults are used meanwhile). */
  loaded: boolean;
  init: () => Promise<void>;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  reset: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  init: async () => {
    // A hung settings store must not leave the window empty: fall back to defaults.
    const timeout = new Promise<Settings>((resolve) =>
      setTimeout(() => resolve(DEFAULT_SETTINGS), INIT_TIMEOUT_MS),
    );
    const loaded = await Promise.race([
      loadSettings().catch(() => DEFAULT_SETTINGS),
      timeout,
    ]);
    set({ ...loaded, loaded: true });
  },
  set: (key, value) => {
    set({ [key]: value } as Partial<Settings>);
    void saveSettings({ [key]: value });
  },
  reset: () => {
    set({ ...DEFAULT_SETTINGS });
    void saveSettings(DEFAULT_SETTINGS);
  },
}));

/** Plain settings values of the store (without actions). */
export const currentSettings = (): Settings =>
  validateSettings(useSettingsStore.getState());
