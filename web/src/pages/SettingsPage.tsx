import { Eye, Palette, Shield } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useUIStore } from '@/stores/uiStore';
import type { ThemeMode } from '@/types/domain';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: 'Light (Warm Ivory)' },
  { value: 'dark', label: 'Dark (Low Glare)' },
  { value: 'system', label: 'Match System' },
];

export function SettingsPage() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const elderLargeText = useUIStore((s) => s.elderLargeText);
  const setElderLargeText = useUIStore((s) => s.setElderLargeText);
  const addToast = useUIStore((s) => s.addToast);

  return (
    <Container size="narrow" className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-[var(--brand-primary)]">Preferences</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Appearance &amp; Theme</span>
          </CardTitle>
          <CardDescription>
            High-contrast themes designed to maintain WCAG 2.2 AA readability in both modes.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {THEME_OPTIONS.map((option) => (
            <Button
              key={option.value}
              variant={theme === option.value ? 'default' : 'outline'}
              onClick={() => {
                setTheme(option.value);
                addToast({ title: `Theme changed to ${option.label}`, variant: 'info' });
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
            <span>Older Adult Accessibility</span>
          </CardTitle>
          <CardDescription>
            Adjust base text size on the My Day view between 19 px and 20 px equivalent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant={elderLargeText ? 'default' : 'outline'}
            size="elder"
            onClick={() => setElderLargeText(!elderLargeText)}
            aria-pressed={elderLargeText}
          >
            {elderLargeText ? 'Large text enabled (20 px)' : 'Enable extra-large text (20 px)'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Privacy &amp; Caching Policy</span>
          </CardTitle>
          <CardDescription>
            Care schedules are held in memory only during active sessions and cleared automatically
            on sign-out or account switch.
          </CardDescription>
        </CardHeader>
      </Card>
    </Container>
  );
}
