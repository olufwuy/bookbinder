// temporary: phase 2 check, remove in phase 4
import { invoke } from '@tauri-apps/api/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../lib/errors';

function FfmpegCheck() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<{
    message: string;
    detail?: string;
  } | null>(null);

  const run = async () => {
    setBusy(true);
    setResult(null);
    setError(null);
    try {
      setResult(await invoke<string>('ffmpeg_version'));
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        className="rounded-md bg-accent px-4 py-2 font-bold text-white disabled:opacity-60"
      >
        {t('ffmpegCheck.button')}
      </button>
      {result && <p className="font-mono text-sm text-fg">{result}</p>}
      {error && (
        <div className="text-center">
          <p className="text-sm text-red-700 dark:text-red-400">
            {error.message}
          </p>
          {error.detail && (
            <p className="font-mono text-xs text-muted">{error.detail}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default FfmpegCheck;
