import { Home, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useI18n } from '@/i18n/useI18n';

export function NotFoundPage() {
  const { t } = useI18n();

  return (
    <Container size="narrow" className="py-12">
      <Card className="text-center">
        <CardHeader>
          <SearchX className="mx-auto h-12 w-12 text-[var(--text-muted)]" aria-hidden="true" />
          <h1 className="mt-2 text-3xl font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
            {t.common.notFoundTitle}
          </h1>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-[var(--text-secondary)]">{t.common.notFoundDesc}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/">
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>{t.common.goHome}</span>
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/today">{t.common.openToday}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </Container>
  );
}
