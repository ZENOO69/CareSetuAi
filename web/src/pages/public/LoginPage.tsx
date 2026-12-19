import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Info, LogIn } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useAuth } from '@/features/auth/useAuth';
import { useUIStore } from '@/stores/uiStore';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { signIn, isConfigured, user } = useAuth();
  const addToast = useUIStore((s) => s.addToast);
  const navigate = useNavigate();
  const [authError, setAuthError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = handleSubmit(async (values) => {
    setAuthError(null);
    try {
      await signIn(values.email, values.password);
      addToast({
        title: 'Signed in',
        description: 'Welcome back to CareSetu AI.',
        variant: 'success',
      });
      navigate('/today');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  });

  return (
    <Container size="narrow" className="py-4">
      <Card>
        <CardHeader>
          <h1 className="text-2xl font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
            Sign in to CareSetu AI
          </h1>
          <CardDescription>
            Sign in with your verified Firebase household account. Care records are never accessed
            without authentication.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!isConfigured && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-info)] bg-[var(--status-info-soft)] p-3.5 text-sm text-[var(--status-info)]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Firebase keys not configured yet</p>
                <p className="mt-0.5">
                  Fake authentication is disabled. Add real <code>VITE_FIREBASE_*</code> values in{' '}
                  <code>web/.env.local</code> to enable live sign-in, or explore the development MSW
                  demo on <Link to="/today" className="underline font-semibold">/today</Link>.
                </p>
              </div>
            </div>
          )}

          {user && (
            <div
              role="status"
              className="rounded-[var(--radius-md)] border border-[var(--status-success)] bg-[var(--status-success-soft)] p-3.5 text-sm text-[var(--status-success)]"
            >
              Signed in as <strong>{user.email}</strong>.
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] p-3.5 text-sm text-[var(--status-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email address</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="asha@example.com"
                hasError={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                hasError={Boolean(errors.password)}
                {...register('password')}
              />
              {errors.password && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              isLoading={isSubmitting}
              loadingLabel="Signing in..."
              disabled={!isConfigured}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in</span>
            </Button>
          </form>
        </CardContent>

        <CardFooter className="justify-between border-t border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]">
          <span>New family caregiver?</span>
          <Link to="/register" className="font-semibold text-[var(--brand-primary)] underline">
            Create an account
          </Link>
        </CardFooter>
      </Card>
    </Container>
  );
}
