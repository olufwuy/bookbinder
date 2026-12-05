import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, resolveAudio, validateSettings } from './settings';

describe('validateSettings', () => {
  it('garbage gives defaults', () => {
    for (const raw of [null, undefined, 5, 'x', []])
      expect(validateSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid values, replaces broken ones field by field', () => {
    const s = validateSettings({
      language: 'ru',
      theme: 'neon',
      outputFolder: '/Книги & co',
      fileNameTemplate: '  ',
      quality: 'high',
      chapterTitles: 7,
      defaultSort: 'manual',
      includeSubfolders: 'never',
      afterFinish: 'openFolder',
      preventSleep: 'yes',
      extra: 1,
    });
    expect(s).toEqual({
      ...DEFAULT_SETTINGS,
      language: 'ru',
      outputFolder: '/Книги & co',
      quality: 'high',
      includeSubfolders: 'never',
      afterFinish: 'openFolder',
    });
  });
  it('accepts false for the boolean and a custom template', () => {
    const s = validateSettings({
      preventSleep: false,
      fileNameTemplate: '{title}',
    });
    expect(s.preventSleep).toBe(false);
    expect(s.fileNameTemplate).toBe('{title}');
  });
});

describe('resolveAudio', () => {
  const p = (bitrateKbps: number | null, channels: number | null) => ({
    bitrateKbps,
    channels,
  });
  it('fixed presets', () => {
    expect(resolveAudio('compact', [])).toEqual({
      bitrateKbps: 48,
      channels: 1,
    });
    expect(resolveAudio('standard', [])).toEqual({
      bitrateKbps: 64,
      channels: 1,
    });
    expect(resolveAudio('high', [])).toEqual({ bitrateKbps: 128, channels: 2 });
  });
  it('source: max of files, clamped to 32..192', () => {
    expect(resolveAudio('source', [p(64, 1), p(96, 2)])).toEqual({
      bitrateKbps: 96,
      channels: 2,
    });
    expect(resolveAudio('source', [p(320, 1)])).toEqual({
      bitrateKbps: 192,
      channels: 1,
    });
    expect(resolveAudio('source', [p(8, 1)]).bitrateKbps).toBe(32);
  });
  it('source: ignores missing data, falls back without any', () => {
    expect(resolveAudio('source', [p(null, null), p(80, null)])).toEqual({
      bitrateKbps: 80,
      channels: 2,
    });
    expect(resolveAudio('source', [])).toEqual({
      bitrateKbps: 128,
      channels: 2,
    });
  });
});

describe('outputFolder validation', () => {
  it.each(['/a', 'C:\\a', 'C:/a', '\\\\srv\\share'])('accepts %s', (f) => {
    expect(validateSettings({ outputFolder: f }).outputFolder).toBe(f);
  });
  it.each(['relative/dir', '', '~/x', 'C:', '\\x'])('rejects %s', (f) => {
    expect(validateSettings({ outputFolder: f }).outputFolder).toBeNull();
  });
});
