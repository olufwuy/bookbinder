import { open } from '@tauri-apps/plugin-dialog';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ImportStatus from '../../components/ImportStatus';
import { useBookStore } from '../../store/useBookStore';
import SettingsButton from '../settings/SettingsButton';

function StartScreen() {
  const { t } = useTranslation();
  const loading = useBookStore((s) => s.loading);
  const openPaths = useBookStore((s) => s.openPaths);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const choose = async () => {
    setDialogError(null);
    try {
      const dir = await open({ directory: true, multiple: false });
      if (typeof dir === 'string') await openPaths([dir]);
    } catch {
      setDialogError(t('errors.unknown'));
    }
  };

  return (
    <main className="relative flex h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <div className="absolute right-4 top-4">
        <SettingsButton />
      </div>
      <h1 className="text-4xl font-semibold text-accent">{t('app.name')}</h1>
      <p className="text-xl">{t('start.title')}</p>
      <button
        type="button"
        className="btn-primary"
        disabled={loading}
        onClick={() => void choose()}
      >
        {t('start.choose')}
      </button>
      <div aria-live="polite" className="min-h-12">
        <ImportStatus />
        {dialogError && (
          <p role="alert" className="text-red-700 dark:text-red-300">
            {dialogError}
          </p>
        )}
      </div>
    </main>
  );
}

export default StartScreen;
