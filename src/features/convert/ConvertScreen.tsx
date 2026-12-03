import { useTranslation } from 'react-i18next';
import { formatDuration } from '../../lib/format';
import { useBookStore } from '../../store/useBookStore';

function ConvertScreen() {
  const { t } = useTranslation();
  const title = useBookStore((s) => s.metadata.title);
  const percent = useBookStore((s) => s.percent);
  const etaMs = useBookStore((s) => s.etaMs);
  const cancel = useBookStore((s) => s.cancelConversion);
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="max-w-xl truncate text-2xl font-semibold" title={title}>
        {title || t('app.name')}
      </h1>
      <p className="text-muted">{t('convert.title')}</p>
      <div
        role="progressbar"
        aria-label={t('convert.title')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-3 w-full max-w-xl overflow-hidden rounded-full bg-muted/20"
      >
        <div
          className="h-full rounded-full bg-indigo-600 transition-[width]"
          style={{ width: `${value}%` }}
        />
      </div>
      <p className="text-xl font-semibold">{value}%</p>
      <p aria-live="off" className="text-muted">
        {etaMs === null
          ? t('convert.estimating')
          : t('convert.eta', { time: formatDuration(etaMs, t) })}
      </p>
      <button
        type="button"
        className="btn-secondary"
        onClick={() => void cancel()}
      >
        {t('common.cancel')}
      </button>
    </main>
  );
}

export default ConvertScreen;
