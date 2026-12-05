import { basename } from '@tauri-apps/api/path';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { revealInFolder } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { isMac } from '../../lib/platform';
import { useBookStore } from '../../store/useBookStore';
import SettingsButton from '../settings/SettingsButton';

function DoneScreen() {
  const { t } = useTranslation();
  const outputPath = useBookStore((s) => s.outputPath);
  const reset = useBookStore((s) => s.reset);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!outputPath) return;
    let cancelled = false;
    basename(outputPath)
      .then((n) => !cancelled && setName(n))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [outputPath]);

  const reveal = async () => {
    if (!outputPath) return;
    setError(null);
    try {
      await revealInFolder(outputPath);
    } catch (e) {
      setError(errorMessage(e, t).message);
    }
  };

  return (
    <main className="relative flex h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <div className="absolute right-4 top-4">
        <SettingsButton />
      </div>
      <h1 className="text-3xl font-semibold text-accent">{t('done.title')}</h1>
      <p className="max-w-xl break-all" title={outputPath ?? undefined}>
        {name}
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          className="btn-primary"
          onClick={() => void reveal()}
        >
          {isMac() ? t('done.showMac') : t('done.showWin')}
        </button>
        <button type="button" className="btn-secondary" onClick={reset}>
          {t('editor.newBook')}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </main>
  );
}

export default DoneScreen;
