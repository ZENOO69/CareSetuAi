import { ArrowLeft, ArrowRight, LayoutDashboard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { AuthPortalCard } from '@/features/auth/AuthPortalCard';

export function LoginPage() {
  return (
    <Container size="narrow" className="space-y-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <Badge variant="primary">Elder Care AI · Sign In</Badge>
          <h1 className="text-2xl font-bold tracking-tight">Account Access</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Home</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/register">
              <span>Create Account</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      <AuthPortalCard initialTab="login" onPageRouteSync />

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
