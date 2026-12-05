import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { openLogDir } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { useBookStore } from '../../store/useBookStore';
import SettingsButton from '../settings/SettingsButton';

function ConvertErrorScreen() {
  const { t } = useTranslation();
  const error = useBookStore((s) => s.convertError);
  const back = useBookStore((s) => s.backToEditor);
  const reset = useBookStore((s) => s.reset);
  const [copied, setCopied] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const { message, detail } = errorMessage(error, t);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(detail ?? '');
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const openLogs = async () => {
    try {
      await openLogDir();
      setLogError(null);
    } catch (e) {
      setLogError(errorMessage(e, t).message);
    }
  };

  return (
    <main className="relative flex h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <div className="absolute right-4 top-4">
        <SettingsButton />
      </div>
      <h1 className="text-2xl font-semibold">{t('convert.failed')}</h1>
      <p role="alert" className="max-w-xl text-red-700 dark:text-red-300">
        {message}
      </p>
      {detail && (
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void copy()}
        >
          {copied ? t('convert.copied') : t('convert.copyDetails')}
        </button>
      )}
      <button
        type="button"
        className="btn-secondary"
        onClick={() => void openLogs()}
      >
        {t('common.openLogs')}
      </button>
      {logError && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {logError}
        </p>
      )}
      <div className="flex gap-3">
        <button
          data-autofocus
          type="button"
          className="btn-primary"
          onClick={back}
        >
          {t('convert.backToBook')}
        </button>
        <button type="button" className="btn-secondary" onClick={reset}>
          {t('editor.newBook')}
        </button>
      </div>
    </main>
  );
}

export default ConvertErrorScreen;
