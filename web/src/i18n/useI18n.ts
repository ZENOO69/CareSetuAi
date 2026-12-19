import { LANGUAGE_LOCALES, TRANSLATIONS } from './translations';
import { useUIStore } from '@/stores/uiStore';

export function useI18n() {
  const language = useUIStore((s) => s.language);
  const setLanguage = useUIStore((s) => s.setLanguage);

  return {
    language,
    setLanguage,
    locale: LANGUAGE_LOCALES[language],
    t: TRANSLATIONS[language],
  };
}
