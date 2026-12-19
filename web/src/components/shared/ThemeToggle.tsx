import { Moon, Sun, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useUIStore } from '@/stores/uiStore';
import type { ThemeMode } from '@/types/domain';

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const THEME_LABEL: Record<ThemeMode, string> = {
  light: 'Light theme',
  dark: 'Dark theme',
  system: 'System theme',
};

export function ThemeToggle() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setTheme(NEXT_THEME[theme])}
      aria-label={`Switch theme, current: ${THEME_LABEL[theme]}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span>{THEME_LABEL[theme]}</span>
    </Button>
  );
}
