import type { TFunction } from 'i18next';
/** Chapter length as m:ss or h:mm:ss (rounded to whole seconds). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Whole hours and minutes for the "Total" line (minutes rounded, carried into hours). */
export function splitHoursMinutes(ms: number): {
  hours: number;
  minutes: number;
} {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  return { hours: Math.floor(totalMin / 60), minutes: totalMin % 60 };
}

/** "2 h 5 min" / "7 min" / "< 1 min" for the remaining-time line. */
export function formatDuration(ms: number, t: TFunction): string {
  const { hours, minutes } = splitHoursMinutes(ms);
  if (hours) return t('duration.hm', { hours, minutes });
  return minutes ? t('duration.m', { minutes }) : t('duration.lessThanMinute');
}
