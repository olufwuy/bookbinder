import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../lib/api';
import { buildConvertJob } from '../lib/convert';
import { runAfterFinish } from '../lib/finish';
import { DEFAULT_SETTINGS } from '../lib/settings';
import { useSettingsStore } from './useSettingsStore';
import { useBookStore } from './useBookStore';

vi.mock('../lib/api', async (orig) => ({
  ...(await orig<typeof import('../lib/api')>()),
  checkOutput: vi.fn(),
  convert: vi.fn(),
  cancelConvert: vi.fn(),
  onConvertProgress: vi.fn(),
  onConvertDone: vi.fn(),
  onConvertError: vi.fn(),
}));
vi.mock('../lib/convert', () => ({
  buildConvertJob: vi.fn(() => ({ job: true })),
  pickOutputFolder: vi.fn(),
}));

vi.mock('../lib/finish', () => ({
  runAfterFinish: vi.fn(),
  unlockAudio: vi.fn(),
}));

const handlers: {
  progress?: (p: api.ConvertProgress) => void;
  done?: (p: string) => void;
  error?: (e: api.AppError) => void;
} = {};
const unlisten = vi.fn();

const editorWithBook = () =>
  useBookStore.setState({
    screen: 'editor',
    outputPath: '/out/A - T.m4b',
    chapters: [
      {
        id: '1',
        title: 'One',
        file: { path: '/b/1.mp3' },
        probe: { durationMs: 1000, error: null },
      } as never,
    ],
    metadata: { ...useBookStore.getState().metadata, title: 'T' },
  });

beforeEach(() => {
  vi.resetAllMocks();
  useBookStore.getState().reset();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  vi.mocked(api.onConvertProgress).mockImplementation(async (cb) => {
    handlers.progress = cb;
    return unlisten;
  });
  vi.mocked(api.onConvertDone).mockImplementation(async (cb) => {
    handlers.done = cb;
    return unlisten;
  });
  vi.mocked(api.onConvertError).mockImplementation(async (cb) => {
    handlers.error = cb;
    return unlisten;
  });
  vi.mocked(api.convert).mockResolvedValue();
  vi.mocked(api.cancelConvert).mockResolvedValue();
});

describe('conversion flow', () => {
  it('start -> progress -> done', async () => {
    editorWithBook();
    vi.mocked(api.checkOutput).mockResolvedValue({
      exists: false,
      alternative: '',
    });
    await useBookStore.getState().requestCreate();
    expect(useBookStore.getState().screen).toBe('convert');
    expect(api.convert).toHaveBeenCalledOnce();
    handlers.progress?.({ percent: 40, elapsedMs: 1, etaMs: 5000 });
    expect(useBookStore.getState()).toMatchObject({ percent: 40, etaMs: 5000 });
    handlers.done?.('/out/final.m4b');
    expect(useBookStore.getState()).toMatchObject({
      screen: 'done',
      outputPath: '/out/final.m4b',
    });
    expect(unlisten).toHaveBeenCalledTimes(3);
  });

  it('asks when the file exists and does not start', async () => {
    editorWithBook();
    vi.mocked(api.checkOutput).mockResolvedValue({
      exists: true,
      alternative: '/out/A - T (1).m4b',
    });
    await useBookStore.getState().requestCreate();
    expect(useBookStore.getState().screen).toBe('editor');
    expect(useBookStore.getState().overwritePrompt).toEqual({
      alternative: '/out/A - T (1).m4b',
    });
    await useBookStore.getState().startConvert('/out/A - T (1).m4b');
    expect(buildConvertJob).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      '/out/A - T (1).m4b',
      expect.anything(),
      false,
    );
    expect(useBookStore.getState()).toMatchObject({
      screen: 'convert',
      outputPath: '/out/A - T (1).m4b',
      overwritePrompt: null,
    });
  });

  it('pre-check error stays on the editor', async () => {
    editorWithBook();
    const e = { code: 'output_not_writable', detail: '' };
    vi.mocked(api.checkOutput).mockRejectedValue(e);
    await useBookStore.getState().requestCreate();
    expect(useBookStore.getState()).toMatchObject({
      screen: 'editor',
      createError: e,
      checking: false,
    });
  });

  it('conversion error shows the error screen, back keeps edits', async () => {
    editorWithBook();
    await useBookStore.getState().startConvert();
    handlers.error?.({ code: 'convert_failed', detail: 'log' });
    expect(useBookStore.getState().screen).toBe('convertError');
    useBookStore.getState().backToEditor();
    expect(useBookStore.getState().screen).toBe('editor');
    expect(useBookStore.getState().chapters).toHaveLength(1);
  });

  it('invoke failure goes to the error screen', async () => {
    editorWithBook();
    vi.mocked(api.convert).mockRejectedValue({
      code: 'convert_busy',
      detail: '',
    });
    await useBookStore.getState().startConvert();
    expect(useBookStore.getState().screen).toBe('convertError');
  });

  it('cancel returns to the editor with edits and ignores late events', async () => {
    editorWithBook();
    await useBookStore.getState().startConvert();
    await useBookStore.getState().cancelConversion();
    expect(api.cancelConvert).toHaveBeenCalledOnce();
    handlers.done?.('/late.m4b');
    expect(useBookStore.getState().screen).toBe('editor');
    expect(useBookStore.getState().chapters).toHaveLength(1);
    expect(useBookStore.getState().metadata.title).toBe('T');
  });

  it('does not start with broken files or an empty list', async () => {
    editorWithBook();
    useBookStore.setState({ chapters: [] });
    await useBookStore.getState().requestCreate();
    expect(api.checkOutput).not.toHaveBeenCalled();
  });

  it('allowOverwrite is false normally and true only after Replace', async () => {
    editorWithBook();
    vi.mocked(api.checkOutput).mockResolvedValue({
      exists: false,
      alternative: '',
    });
    await useBookStore.getState().requestCreate();
    expect(vi.mocked(buildConvertJob).mock.calls[0][5]).toBe(false);
    useBookStore.getState().cancelConversion();
    await useBookStore.getState().startConvert(undefined, true);
    expect(vi.mocked(buildConvertJob).mock.calls[1][5]).toBe(true);
  });

  it('does not start while loading, checking or without a path', async () => {
    for (const patch of [
      { loading: true },
      { checking: true },
      { outputPath: null },
    ]) {
      editorWithBook();
      useBookStore.setState(patch);
      await useBookStore.getState().requestCreate();
    }
    expect(api.checkOutput).not.toHaveBeenCalled();
  });

  it('output_exists returns to the overwrite question', async () => {
    editorWithBook();
    vi.mocked(api.checkOutput).mockResolvedValue({
      exists: true,
      alternative: '/out/A - T (1).m4b',
    });
    await useBookStore.getState().startConvert();
    handlers.error?.({ code: 'output_exists', detail: '' });
    await vi.waitFor(() =>
      expect(useBookStore.getState().overwritePrompt).not.toBeNull(),
    );
    expect(useBookStore.getState().screen).toBe('editor');
  });
});

describe('settings applied to the conversion', () => {
  it('quality goes to check_output and the job', async () => {
    useSettingsStore.setState({ quality: 'high' });
    editorWithBook();
    vi.mocked(api.checkOutput).mockResolvedValue({
      exists: false,
      alternative: '',
    });
    await useBookStore.getState().requestCreate();
    expect(api.checkOutput).toHaveBeenCalledWith('/out/A - T.m4b', 1000, 128);
    expect(buildConvertJob).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      '/out/A - T.m4b',
      { bitrateKbps: 128, channels: 2 },
      false,
    );
  });

  it.each(['nothing', 'openFolder', 'sound'] as const)(
    'afterFinish=%s runs the action with the final path',
    async (afterFinish) => {
      useSettingsStore.setState({ afterFinish });
      editorWithBook();
      vi.mocked(api.checkOutput).mockResolvedValue({
        exists: false,
        alternative: '',
      });
      await useBookStore.getState().requestCreate();
      handlers.done?.('/out/final.m4b');
      expect(runAfterFinish).toHaveBeenCalledWith(
        afterFinish,
        '/out/final.m4b',
      );
    },
  );
});
