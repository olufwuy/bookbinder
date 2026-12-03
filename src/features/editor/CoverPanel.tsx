import { open } from '@tauri-apps/plugin-dialog';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../lib/errors';
import { IMAGE_EXTENSIONS } from '../../lib/images';
import { useBookStore } from '../../store/useBookStore';

function CoverPanel({ highlight }: { highlight: boolean }) {
  const { t } = useTranslation();
  const preview = useBookStore((s) => s.coverPreview);
  const coverError = useBookStore((s) => s.coverError);
  const sourceFolder = useBookStore((s) => s.sourceFolder);
  const replaceCover = useBookStore((s) => s.replaceCover);
  const setCoverError = useBookStore((s) => s.setCoverError);
  const err = coverError ? errorMessage(coverError, t) : null;

  const choose = async () => {
    try {
      const path = await open({
        multiple: false,
        directory: false,
        filters: [
          { name: t('editor.coverFilter'), extensions: IMAGE_EXTENSIONS },
        ],
        defaultPath: sourceFolder ?? undefined,
      });
      if (typeof path === 'string') await replaceCover(path);
    } catch (error) {
      setCoverError(error);
    }
  };

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-xl ${
          highlight ? 'outline outline-4 outline-dashed outline-accent' : ''
        }`}
      >
        {preview ? (
          <img
            src={preview}
            alt={t('editor.cover')}
            className="aspect-square w-full rounded-xl object-cover shadow"
          />
        ) : (
          <div
            role="img"
            aria-label={t('editor.noCover')}
            className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl bg-muted/15 text-muted"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-12 w-12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 16-5-5-9 9" />
            </svg>
            <span className="text-sm">{t('editor.noCover')}</span>
          </div>
        )}
        {highlight && (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center rounded-xl bg-accent/30 p-3 text-center"
          >
            <span className="rounded-lg bg-surface px-3 py-2 text-sm font-semibold shadow">
              {t('editor.coverDrop')}
            </span>
          </div>
        )}
      </div>
      <button
        type="button"
        className="btn-secondary w-full"
        onClick={() => void choose()}
      >
        {t('editor.coverReplace')}
      </button>
      {err && (
        <p
          role="alert"
          title={err.detail}
          className="text-sm text-red-700 dark:text-red-300"
        >
          {err.message}
        </p>
      )}
    </div>
  );
}

export default CoverPanel;
