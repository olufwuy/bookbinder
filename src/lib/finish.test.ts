import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from './api';
import { runAfterFinish } from './finish';

vi.mock('./api', () => ({ revealInFolder: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.revealInFolder).mockResolvedValue();
});

describe('runAfterFinish', () => {
  it('openFolder reveals the file', () => {
    runAfterFinish('openFolder', '/out/Книга & co.m4b');
    expect(api.revealInFolder).toHaveBeenCalledWith('/out/Книга & co.m4b');
  });
  it('a failed reveal is swallowed', async () => {
    vi.mocked(api.revealInFolder).mockRejectedValue(new Error('x'));
    expect(() => runAfterFinish('openFolder', '/o.m4b')).not.toThrow();
    await Promise.resolve();
  });
  it('nothing and sound do not reveal', () => {
    runAfterFinish('nothing', '/o.m4b');
    runAfterFinish('sound', '/o.m4b'); // no Web Audio here: silent
    expect(api.revealInFolder).not.toHaveBeenCalled();
  });
});
