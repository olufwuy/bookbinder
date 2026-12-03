import { useState } from 'react';
import { useTranslation } from 'react-i18next';

function UnsupportedBanner({ files }: { files: string[] }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  if (files.length === 0) return null;
  return (
    <div
      role="status"
      className="mb-3 rounded-xl border border-yellow-400 bg-yellow-100 px-4 py-2 text-sm text-yellow-950 dark:border-yellow-600 dark:bg-yellow-950/40 dark:text-yellow-100"
    >
      <div className="flex items-center justify-between gap-3">
        <span>{t('editor.unsupported', { count: files.length })}</span>
        <button
          type="button"
          className="rounded px-2 py-1 font-medium underline"
          aria-expanded={shown}
          onClick={() => setShown(!shown)}
        >
          {shown ? t('editor.hide') : t('editor.show')}
        </button>
      </div>
      {shown && (
        <ul className="mt-2 max-h-32 list-disc overflow-y-auto pl-5">
          {files.map((f) => (
            <li key={f} className="break-all">
              {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default UnsupportedBanner;
