import { useTranslation } from 'react-i18next';
import { useBookStore } from '../../store/useBookStore';

function CoverPanel() {
  const { t } = useTranslation();
  const preview = useBookStore((s) => s.coverPreview);
  return preview ? (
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
  );
}

export default CoverPanel;
