import { Eye, Languages, Palette, Shield } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import type { ThemeMode } from '@/types/domain';

export function SettingsPage() {
  const { t } = useI18n();
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const elderLargeText = useUIStore((s) => s.elderLargeText);
  const setElderLargeText = useUIStore((s) => s.setElderLargeText);
  const addToast = useUIStore((s) => s.addToast);

  const themeOptions: { value: ThemeMode; label: string }[] = [
    { value: 'light', label: t.settings.themeLight },
    { value: 'dark', label: t.settings.themeDark },
    { value: 'system', label: t.settings.themeSystem },
  ];

  return (
    <Container size="narrow" className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-[var(--brand-primary)]">{t.settings.eyebrow}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t.settings.title}</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Languages className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{t.settings.languageTitle}</span>
          </CardTitle>
          <CardDescription>{t.settings.languageDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <LanguageSwitcher elderSize />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{t.settings.appearanceTitle}</span>
          </CardTitle>
          <CardDescription>{t.settings.appearanceDesc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {themeOptions.map((option) => (
            <Button
              key={option.value}
              variant={theme === option.value ? 'default' : 'outline'}
              onClick={() => {
                setTheme(option.value);
                addToast({ title: option.label, variant: 'info' });
              }}
              aria-pressed={theme === option.value}
            >
              {option.label}
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{t.settings.elderAccessTitle}</span>
          </CardTitle>
          <CardDescription>{t.settings.elderAccessDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant={elderLargeText ? 'default' : 'outline'}
            size="elder"
            onClick={() => setElderLargeText(!elderLargeText)}
            aria-pressed={elderLargeText}
          >
            {elderLargeText ? t.settings.elderLargeOn : t.settings.elderLargeOff}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{t.settings.privacyTitle}</span>
          </CardTitle>
          <CardDescription>{t.settings.privacyDesc}</CardDescription>
        </CardHeader>
      </Card>
    </Container>
  );
}
