import type { TFunction } from 'i18next';
import i18n from '../i18n';

export interface AppError {
  code: string;
  detail: string;
}

export function isAppError(e: unknown): e is AppError {
  return (
    typeof e === 'object' &&
    e !== null &&
    typeof (e as Record<string, unknown>).code === 'string' &&
    typeof (e as Record<string, unknown>).detail === 'string'
  );
}

export function errorMessage(
  e: unknown,
  t: TFunction,
): { message: string; detail?: string } {
  if (isAppError(e)) {
    const key = `errors.${e.code}`;
    return {
      message: i18n.exists(key) ? t(key, '') : t('errors.unknown'),
      detail: e.detail,
    };
  }
  return { message: t('errors.unknown'), detail: String(e) };
}
