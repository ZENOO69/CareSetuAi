import { Languages } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { LANGUAGE_LABELS, type AppLanguage } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';

const LANGUAGES: AppLanguage[] = ['en', 'hi', 'mr'];

export function LanguageSwitcher({ elderSize = false }: { elderSize?: boolean }) {
  const { language, setLanguage } = useI18n();

  return (
    <div
      role="group"
      aria-label="Language selection"
      className="inline-flex flex-wrap items-center gap-1.5"
    >
      <Languages className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
      {LANGUAGES.map((lang) => {
        const active = language === lang;
        return (
          <Button
            key={lang}
            size={elderSize ? 'elder' : 'sm'}
            variant={active ? 'default' : 'outline'}
            onClick={() => setLanguage(lang)}
            aria-pressed={active}
          >
            {LANGUAGE_LABELS[lang]}
          </Button>
        );
      })}
    </div>
  );
}
