import { useTranslation } from 'react-i18next';

function DropOverlay() {
  const { t } = useTranslation();
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-4 border-dashed border-accent bg-accent/15"
    >
      <span className="rounded-xl bg-surface px-6 py-3 text-lg font-semibold shadow">
        {t('start.dropHere')}
      </span>
    </div>
  );
}

export default DropOverlay;
