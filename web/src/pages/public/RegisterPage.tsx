import { ArrowLeft, ArrowRight, ShieldCheck, UserRoundCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';

export function RegisterPage() {
  return (
    <Container size="default" className="space-y-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Badge variant="primary">Elder Care AI · Create Account</Badge>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Choose Registration Type
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Create a read-only Elderly Family Member account or an authorized Family Caregiver account.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link to="/login">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Sign In</span>
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="border-2 border-[var(--brand-primary)]/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <UserRoundCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Elderly Family Member Registration</span>
            </CardTitle>
            <CardDescription>
              Join your family household to follow routines, view appointments, check caregiver updates, and send SOS alerts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="elder" className="w-full">
              <Link to="/register/elder">
                <span>Register as Elderly Member</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-2 border-[var(--border-strong)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <ShieldCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Family Caregiver Registration</span>
            </CardTitle>
            <CardDescription>
              Create a caregiver account to coordinate tasks, appointments, handovers, family invitations, and emergency response.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="elder" className="w-full">
              <Link to="/register/caregiver">
                <span>Register as Family Caregiver</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
