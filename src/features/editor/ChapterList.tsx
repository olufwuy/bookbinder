import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../lib/errors';
import { formatClock, splitHoursMinutes } from '../../lib/format';
import {
  totalDurationMs,
  useBookStore,
  type Chapter,
} from '../../store/useBookStore';

function Row({ chapter, index }: { chapter: Chapter; index: number }) {
  const { t } = useTranslation();
  const err = chapter.probe?.error
    ? errorMessage(chapter.probe.error, t)
    : null;
  const ms = chapter.probe?.durationMs;
  return (
    <li
      title={err ? `${err.message}\n${err.detail ?? ''}` : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
        err
          ? 'bg-red-100 text-red-900 dark:bg-red-950/50 dark:text-red-200'
          : 'bg-surface'
      }`}
    >
      {/* phase 5: drag handle goes here */}
      <span className="w-8 text-right tabular-nums text-muted">
        {String(index + 1).padStart(2, '0')}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate">{chapter.title}</div>
        {err && (
          <div className="text-xs text-red-900 dark:text-red-200">
            {err.message}
          </div>
        )}
      </div>
      <span
        className={`tabular-nums ${
          err ? 'text-red-900 dark:text-red-200' : 'text-muted'
        }`}
      >
        {!err && ms != null ? formatClock(ms) : '–'}
      </span>
    </li>
  );
}

function ChapterList() {
  const { t } = useTranslation();
  const chapters = useBookStore((s) => s.chapters);
  const totalMs = totalDurationMs(chapters);
  const { hours, minutes } = splitHoursMinutes(totalMs);
  const duration =
    totalMs > 0 && hours === 0 && minutes === 0
      ? t('duration.lessThanMinute')
      : hours
        ? t('duration.hm', { hours, minutes })
        : t('duration.m', { minutes });
  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label={t('editor.chapters')}
    >
      <ul className="flex-1 space-y-1 overflow-y-auto pr-2 [scrollbar-gutter:stable]">
        {chapters.map((c, i) => (
          <Row key={c.id} chapter={c} index={i} />
        ))}
      </ul>
      <p className="pt-3 text-sm text-muted">
        {t('editor.total', { count: chapters.length, duration })}
      </p>
    </section>
  );
}

export default ChapterList;
