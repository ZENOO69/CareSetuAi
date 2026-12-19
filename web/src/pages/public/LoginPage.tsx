import { ArrowLeft, ArrowRight, ShieldCheck, UserRoundCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';

export function LoginPage() {
  return (
    <Container size="default" className="space-y-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Badge variant="primary">Elder Care AI · Choose Login Portal</Badge>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Select Your Account Portal
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Elderly family members and family caregivers have separate login screens and dedicated permissions.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="border-2 border-[var(--brand-primary)]/40">
          <CardHeader>
            <div className="flex items-center gap-2 text-[var(--brand-primary)]">
              <UserRoundCheck className="h-6 w-6" aria-hidden="true" />
              <CardTitle className="text-xl">Elderly Family Member Login</CardTitle>
            </div>
            <CardDescription className="text-base">
              Simple, high-contrast portal to view your daily routine, appointments, caregiver updates, AI Health chat, and One-Tap SOS (read-only schedule).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Button asChild size="elder" className="w-full">
              <Link to="/login/elder">
                <span>Login as Elderly Family Member</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="md" className="w-full">
              <Link to="/register/elder">Register Elderly Member Account</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-2 border-[var(--border-strong)]">
          <CardHeader>
            <div className="flex items-center gap-2 text-[var(--brand-primary)]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              <CardTitle className="text-xl">Family Caregiver / Caretaker Login</CardTitle>
            </div>
            <CardDescription className="text-base">
              Authorized management workspace to schedule tasks, coordinate family handovers, invite members, view SHA-256 audit logs, and manage emergencies.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Button asChild size="elder" className="w-full">
              <Link to="/login/caregiver">
                <span>Login as Family Caregiver</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="md" className="w-full">
              <Link to="/register/caregiver">Register Family Caregiver</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
