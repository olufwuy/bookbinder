import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import ru from './locales/ru.json';
import sl from './locales/sl.json';
import type { Language } from './lib/settings';

const supported = ['en', 'ru', 'sl'];

/** `system` becomes the OS language when supported, else English. */
export function resolveLanguage(pref: Language): string {
  if (pref !== 'system') return pref;
  const system = navigator.language.slice(0, 2).toLowerCase();
  return supported.includes(system) ? system : 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ru: { translation: ru },
    sl: { translation: sl },
  },
  lng: resolveLanguage('system'),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
