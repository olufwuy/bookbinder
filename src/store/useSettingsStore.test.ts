import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../lib/settings';
import * as storage from '../lib/settingsStorage';
import { currentSettings, useSettingsStore } from './useSettingsStore';

vi.mock('../lib/settingsStorage', () => ({
  loadSettings: vi.fn(),
  saveSettings: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, loaded: false });
});

describe('settings store', () => {
  it('starts with defaults', () => {
    expect(currentSettings()).toEqual(DEFAULT_SETTINGS);
  });
  it('set changes the value and saves it', () => {
    useSettingsStore.getState().set('theme', 'dark');
    expect(useSettingsStore.getState().theme).toBe('dark');
    expect(storage.saveSettings).toHaveBeenCalledWith({ theme: 'dark' });
  });
  it('reset returns to defaults and saves them', () => {
    useSettingsStore.getState().set('quality', 'high');
    useSettingsStore.getState().set('outputFolder', '/Книги');
    useSettingsStore.getState().reset();
    expect(currentSettings()).toEqual(DEFAULT_SETTINGS);
    expect(storage.saveSettings).toHaveBeenLastCalledWith(DEFAULT_SETTINGS);
  });
  it('init applies the loaded settings and marks the store loaded', async () => {
    vi.mocked(storage.loadSettings).mockResolvedValue({
      ...DEFAULT_SETTINGS,
      language: 'sl',
    });
    await useSettingsStore.getState().init();
    expect(useSettingsStore.getState()).toMatchObject({
      language: 'sl',
      loaded: true,
    });
  });
  it('init falls back to defaults when loading hangs', async () => {
    vi.useFakeTimers();
    vi.mocked(storage.loadSettings).mockReturnValue(new Promise(() => {}));
    const done = useSettingsStore.getState().init();
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    vi.useRealTimers();
    expect(useSettingsStore.getState()).toMatchObject({
      ...DEFAULT_SETTINGS,
      loaded: true,
    });
  });
  it('works in memory when saving fails silently (outside Tauri)', async () => {
    vi.mocked(storage.saveSettings).mockResolvedValue();
    useSettingsStore.getState().set('afterFinish', 'nothing');
    expect(useSettingsStore.getState().afterFinish).toBe('nothing');
  });
});
