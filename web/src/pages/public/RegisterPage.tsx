import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Info, UserPlus } from 'lucide-react';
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

const registerSchema = z
  .object({
    name: z.string().min(2, 'Enter your full name.'),
    email: z.string().email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerAccount, isConfigured } = useAuth();
  const addToast = useUIStore((s) => s.addToast);
  const navigate = useNavigate();
  const [authError, setAuthError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = handleSubmit(async (values) => {
    setAuthError(null);
    try {
      await registerAccount(values.name, values.email, values.password);
      addToast({
        title: 'Account created',
        description: 'Continue household onboarding to set up your care circle.',
        variant: 'success',
      });
      navigate('/onboarding');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to register.');
    }
  });

  return (
    <Container size="narrow" className="py-4">
      <Card>
        <CardHeader>
          <h1 className="text-2xl font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
            Create your CareSetu AI account
          </h1>
          <CardDescription>
            Register using Firebase Authentication to join or start a household care workspace.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!isConfigured && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-info)] bg-[var(--status-info-soft)] p-3.5 text-sm text-[var(--status-info)]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Add real Firebase config in <code>web/.env.local</code> to enable registration.
              </span>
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
              <Label htmlFor="reg-name">Full name</Label>
              <Input
                id="reg-name"
                placeholder="Asha Sharma"
                hasError={Boolean(errors.name)}
                {...register('name')}
              />
              {errors.name && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-email">Email address</Label>
              <Input
                id="reg-email"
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
              <Label htmlFor="reg-password">Password</Label>
              <Input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                hasError={Boolean(errors.password)}
                {...register('password')}
              />
              {errors.password && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-confirm">Confirm password</Label>
              <Input
                id="reg-confirm"
                type="password"
                autoComplete="new-password"
                hasError={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              isLoading={isSubmitting}
              loadingLabel="Creating account..."
              disabled={!isConfigured}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Create account</span>
            </Button>
          </form>
        </CardContent>

        <CardFooter className="justify-between border-t border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]">
          <span>Already have an account?</span>
          <Link to="/login" className="font-semibold text-[var(--brand-primary)] underline">
            Sign in
          </Link>
        </CardFooter>
      </Card>
    </Container>
  );
}
