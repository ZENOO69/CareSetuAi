import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { AuthPortalCard } from '@/features/auth/AuthPortalCard';

export function RegisterPage() {
  return (
    <Container size="narrow" className="space-y-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <Badge variant="primary">Elder Care AI · Create Account</Badge>
          <h1 className="text-2xl font-bold tracking-tight">Create Elder Care AI Account</h1>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/login">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Sign In</span>
          </Link>
        </Button>
      </div>

      <AuthPortalCard initialTab="register" onPageRouteSync />

      <div className="flex justify-end">
        <Button asChild variant="ghost" size="sm">
          <Link to="/dashboard">
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            <span>Continue to Care Dashboard</span>
          </Link>
        </Button>
      </div>
    </Container>
  );
}
