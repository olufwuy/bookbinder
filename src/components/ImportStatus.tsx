import { useTranslation } from 'react-i18next';
import { errorMessage } from '../lib/errors';
import { useBookStore } from '../store/useBookStore';

/** Scanning spinner, "no mp3" and error messages of the import. */
function ImportStatus() {
  const { t } = useTranslation();
  const loading = useBookStore((s) => s.loading);
  const emptyFolder = useBookStore((s) => s.emptyFolder);
  const error = useBookStore((s) => s.error);
  const err = error ? errorMessage(error, t) : null;
  return (
    <>
      {loading && (
        <p className="flex items-center justify-center gap-2 text-muted">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent"
          />
          {t('start.scanning')}
        </p>
      )}
      {emptyFolder && <p role="alert">{t('start.emptyFolder')}</p>}
      {err && (
        <p
          role="alert"
          title={err.detail}
          className="text-red-700 dark:text-red-300"
        >
          {err.message}
        </p>
      )}
    </>
  );
}

export default ImportStatus;
