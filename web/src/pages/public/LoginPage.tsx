import { Container } from '@/components/ui/Container';
import { AuthPortalCard } from '@/features/auth/AuthPortalCard';

export function LoginPage() {
  return (
    <Container size="narrow" className="space-y-4 py-4">
      <h1 className="text-2xl font-bold tracking-tight">Account Access</h1>
      <AuthPortalCard initialTab="login" />
    </Container>
  );
}
