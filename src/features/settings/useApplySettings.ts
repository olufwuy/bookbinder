import { useEffect } from 'react';
import i18n, { resolveLanguage } from '../../i18n';
import { applyTheme } from '../../lib/theme';
import { useSettingsStore } from '../../store/useSettingsStore';

/** Applies theme and language settings to the document as they change. */
export function useApplySettings(): void {
  const theme = useSettingsStore((s) => s.theme);
  const language = useSettingsStore((s) => s.language);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  useEffect(() => {
    const lng = resolveLanguage(language);
    void i18n.changeLanguage(lng);
    document.documentElement.lang = lng;
  }, [language]);
}
