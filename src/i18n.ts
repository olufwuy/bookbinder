import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import ru from './locales/ru.json';
import sl from './locales/sl.json';

const supported = ['en', 'ru', 'sl'];
const system = navigator.language.slice(0, 2).toLowerCase();

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ru: { translation: ru },
    sl: { translation: sl },
  },
  lng: supported.includes(system) ? system : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
