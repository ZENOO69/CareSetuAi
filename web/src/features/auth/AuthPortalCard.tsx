import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LogIn,
  ShieldCheck,
  UserPlus,
  UserRoundCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useAuth, type PortalRole } from '@/features/auth/useAuth';
import { useUIStore } from '@/stores/uiStore';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

const registerSchema = z
  .object({
    full_name: z.string().min(2, 'Enter your full name.'),
    email: z.string().email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
    caregiverSubRole: z.enum(['caregiver', 'coordinator']),
    organization_name: z.string().min(2, 'Enter your household or company name.'),
    household_id: z.string().optional(),
    elder_name: z.string().optional(),
    phone_e164: z.string().optional(),
    preferred_language: z.enum(['en', 'hi', 'mr']),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export function AuthPortalCard({
  portalRole = 'caregiver',
  initialTab = 'login',
  onPageRouteSync = false,
}: {
  portalRole?: PortalRole;
  initialTab?: 'login' | 'register';
  onPageRouteSync?: boolean;
}) {
  const isElderPortal = portalRole === 'older_adult';
  const [internalTab, setInternalTab] = React.useState<'login' | 'register'>(initialTab);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const { signIn, register: registerUser, account, logout, isConfigured } = useAuth();
  const addToast = useUIStore((s) => s.addToast);
  const navigate = useNavigate();
  const location = useLocation();

  const tab: 'login' | 'register' = onPageRouteSync
    ? location.pathname.includes('register')
      ? 'register'
      : 'login'
    : internalTab;

  const searchParams = new URLSearchParams(location.search);
  const invitedHouseholdId = searchParams.get('household')?.trim() ?? '';
  const invitedOrgName = searchParams.get('org')?.trim() ?? '';

  const switchPage = (nextTab: 'login' | 'register') => {
    setAuthError(null);
    if (onPageRouteSync) {
      const base = nextTab === 'login' ? '/login' : '/register';
      navigate(`${base}/${isElderPortal ? 'elder' : 'caregiver'}`);
    } else {
      setInternalTab(nextTab);
    }
  };

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      caregiverSubRole: 'caregiver',
      organization_name: invitedOrgName || 'Prajwalit & Roshan Home',
      household_id: invitedHouseholdId,
      preferred_language: 'en',
    },
  });

  React.useEffect(() => {
    if (invitedHouseholdId) {
      registerForm.setValue('household_id', invitedHouseholdId);
    }
    if (invitedOrgName) {
      registerForm.setValue('organization_name', invitedOrgName);
    }
  }, [invitedHouseholdId, invitedOrgName, registerForm]);

  const onLogin = loginForm.handleSubmit(async (values) => {
    setAuthError(null);
    try {
      const signedIn = await signIn(values.email, values.password, portalRole);
      addToast({
        title: `Signed in as ${signedIn.full_name}`,
        description: `${signedIn.organization_name} · ${
          signedIn.role === 'older_adult' ? 'Elderly Family Member' : 'Family Caregiver'
        }`,
        variant: 'success',
      });
      navigate(signedIn.role === 'older_adult' ? '/my-day' : '/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  });

  const onRegister = registerForm.handleSubmit(async (values) => {
    setAuthError(null);
    try {
      const assignedRole = isElderPortal ? 'older_adult' : values.caregiverSubRole;
      const created = await registerUser({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        role: assignedRole,
        organization_name: values.organization_name.trim(),
        household_id: values.household_id?.trim() || null,
        elder_name: isElderPortal ? values.full_name.trim() : values.elder_name?.trim() || null,
        phone_e164: values.phone_e164?.trim() || null,
        preferred_language: values.preferred_language,
      });
      addToast({
        title: isElderPortal ? 'Elderly member account ready' : 'Caregiver account created',
        description: `Household ID: ${created.household_id} · Verified (${created.hash_algorithm}).`,
        variant: 'success',
      });
      navigate(created.role === 'older_adult' ? '/my-day' : '/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    }
  });

  return (
    <Card
      className={
        isElderPortal
          ? 'border-2 border-[var(--brand-primary)]/50 shadow-[var(--shadow-md)]'
          : 'border-[var(--border-strong)] shadow-[var(--shadow-md)]'
      }
    >
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant={isElderPortal ? 'info' : 'primary'}>
            {isElderPortal ? (
              <UserRoundCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isElderPortal
                ? 'Role 1 · Elderly Family Member Portal'
                : 'Role 2 · Family Caregiver / Caretaker Portal'}
            </span>
          </Badge>
          <span className="rounded-full bg-[var(--bg-surface-muted)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
            Page {tab === 'login' ? '1' : '2'} of 2
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Account authentication"
          className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            onClick={() => switchPage('login')}
            className={`min-h-[46px] rounded-[var(--radius-sm)] px-3 text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'login'
                ? 'bg-[var(--brand-primary)] text-[var(--text-inverse)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'register'}
            onClick={() => switchPage('register')}
            className={`min-h-[46px] rounded-[var(--radius-sm)] px-3 text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'register'
                ? 'bg-[var(--brand-primary)] text-[var(--text-inverse)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isElderPortal ? 'Join as Elderly Member' : 'Register Caregiver'}
          </button>
        </div>

        <div>
          <CardTitle className={isElderPortal ? 'text-2xl' : 'text-xl'}>
            {tab === 'login'
              ? isElderPortal
                ? 'Elderly Family Member Sign In'
                : 'Family Caregiver / Caretaker Sign In'
              : isElderPortal
                ? 'Create Elderly Member Account'
                : 'Create Family Caregiver Account'}
          </CardTitle>
          <CardDescription className={isElderPortal ? 'text-base' : 'text-sm'}>
            {isElderPortal
              ? 'Read-only access to your daily schedule, upcoming appointments, caregiver updates, AI Health assistance, and One-Tap SOS.'
              : 'Full caregiver access to manage assigned older adults, schedules, appointments, handovers, and SOS alerts.'}
            {isConfigured ? ' Authenticated via Firebase Auth + Backend RBAC.' : ''}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {account && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--status-success)] bg-[var(--status-success-soft)] p-3 text-sm text-[var(--status-success)]"
          >
            <span className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Signed in as {account.full_name} (
                {account.role === 'older_adult' ? 'Elderly Member' : 'Caregiver'})
              </span>
            </span>
            <div className="flex items-center gap-2">
              <Button asChild size="sm" variant="default">
                <Link to={account.role === 'older_adult' ? '/my-day' : '/dashboard'}>
                  Open Workspace
                </Link>
              </Button>
              <Button size="sm" variant="outline" onClick={() => void logout()}>
                Sign out
              </Button>
            </div>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] p-3 text-sm text-[var(--status-danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{authError}</span>
          </div>
        )}

        {tab === 'login' ? (
          <form onSubmit={onLogin} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor={`auth-login-email-${portalRole}`}>Email address</Label>
              <Input
                id={`auth-login-email-${portalRole}`}
                type="email"
                autoComplete="email"
                placeholder={isElderPortal ? 'dadaji@family.org' : 'prajwalit@eldercare.org'}
                className={isElderPortal ? 'min-h-[48px] text-base' : ''}
                hasError={Boolean(loginForm.formState.errors.email)}
                {...loginForm.register('email')}
              />
              {loginForm.formState.errors.email && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`auth-login-password-${portalRole}`}>Password</Label>
              <Input
                id={`auth-login-password-${portalRole}`}
                type="password"
                autoComplete="current-password"
                className={isElderPortal ? 'min-h-[48px] text-base' : ''}
                hasError={Boolean(loginForm.formState.errors.password)}
                {...loginForm.register('password')}
              />
              {loginForm.formState.errors.password && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              size="elder"
              className="min-h-[48px] w-full"
              isLoading={loginForm.formState.isSubmitting}
              loadingLabel="Signing in..."
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>
                {isElderPortal
                  ? 'Sign In & Open My Day'
                  : 'Sign In & Open Caregiver Dashboard'}
              </span>
            </Button>
          </form>
        ) : (
          <form onSubmit={onRegister} className="space-y-3.5" noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`auth-reg-name-${portalRole}`}>Full name</Label>
                <Input
                  id={`auth-reg-name-${portalRole}`}
                  placeholder={isElderPortal ? 'Dadaji' : 'Prajwalit'}
                  hasError={Boolean(registerForm.formState.errors.full_name)}
                  {...registerForm.register('full_name')}
                />
                {registerForm.formState.errors.full_name && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {registerForm.formState.errors.full_name.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor={`auth-reg-org-${portalRole}`}>Family Household Name</Label>
                <Input
                  id={`auth-reg-org-${portalRole}`}
                  placeholder="Prajwalit & Roshan Home"
                  hasError={Boolean(registerForm.formState.errors.organization_name)}
                  {...registerForm.register('organization_name')}
                />
                {registerForm.formState.errors.organization_name && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {registerForm.formState.errors.organization_name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`auth-reg-email-${portalRole}`}>Email address</Label>
                <Input
                  id={`auth-reg-email-${portalRole}`}
                  type="email"
                  autoComplete="email"
                  placeholder={isElderPortal ? 'dadaji@family.org' : 'prajwalit@eldercare.org'}
                  hasError={Boolean(registerForm.formState.errors.email)}
                  {...registerForm.register('email')}
                />
                {registerForm.formState.errors.email && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {registerForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor={`auth-reg-phone-${portalRole}`}>Phone (optional, E.164)</Label>
                <Input
                  id={`auth-reg-phone-${portalRole}`}
                  type="tel"
                  placeholder="+919822001122"
                  {...registerForm.register('phone_e164')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {!isElderPortal && (
                <div className="space-y-1">
                  <Label htmlFor="auth-reg-role">Caregiver Account Type</Label>
                  <select
                    id="auth-reg-role"
                    {...registerForm.register('caregiverSubRole')}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    <option value="caregiver">Family Caregiver</option>
                    <option value="coordinator">Care Coordinator</option>
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor={`auth-reg-lang-${portalRole}`}>Preferred Language</Label>
                <select
                  id={`auth-reg-lang-${portalRole}`}
                  {...registerForm.register('preferred_language')}
                  className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor={`auth-reg-hh-${portalRole}`}>
                Family Household ID (optional — paste ID to join existing household)
              </Label>
              <Input
                id={`auth-reg-hh-${portalRole}`}
                placeholder="Leave blank to create an isolated household"
                {...registerForm.register('household_id')}
              />
              {invitedHouseholdId && (
                <p className="text-xs font-medium text-[var(--brand-primary)]">
                  Linked via family invitation to Household ID: {invitedHouseholdId}
                </p>
              )}
            </div>

            {!isElderPortal && (
              <div className="space-y-1">
                <Label htmlFor="auth-reg-elder">Assigned elderly family member (optional)</Label>
                <Input
                  id="auth-reg-elder"
                  placeholder="Dadaji"
                  {...registerForm.register('elder_name')}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`auth-reg-pw-${portalRole}`}>Password</Label>
                <Input
                  id={`auth-reg-pw-${portalRole}`}
                  type="password"
                  autoComplete="new-password"
                  hasError={Boolean(registerForm.formState.errors.password)}
                  {...registerForm.register('password')}
                />
                {registerForm.formState.errors.password && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor={`auth-reg-confirm-${portalRole}`}>Confirm password</Label>
                <Input
                  id={`auth-reg-confirm-${portalRole}`}
                  type="password"
                  autoComplete="new-password"
                  hasError={Boolean(registerForm.formState.errors.confirmPassword)}
                  {...registerForm.register('confirmPassword')}
                />
                {registerForm.formState.errors.confirmPassword && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {registerForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>

            <Button
              type="submit"
              size="elder"
              className="min-h-[48px] w-full"
              isLoading={registerForm.formState.isSubmitting}
              loadingLabel="Creating account..."
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {isElderPortal
                  ? 'Create Elderly Account & Open My Day'
                  : 'Create Caregiver Account & Open Dashboard'}
              </span>
            </Button>
          </form>
        )}

        <nav
          aria-label="Login paging controls"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3"
        >
          {tab === 'login' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-[44px]"
              onClick={() => switchPage('register')}
            >
              <span>Next: Create Account</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-[44px]"
              onClick={() => switchPage('login')}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back: Sign In</span>
            </Button>
          )}

          <Link
            to={isElderPortal ? '/login/caregiver' : '/login/elder'}
            className="text-xs font-semibold text-[var(--brand-primary)] hover:underline"
          >
            {isElderPortal
              ? 'Family Caregiver? Switch to Caregiver Login'
              : 'Elderly Family Member? Switch to Elderly Login'}
          </Link>
        </nav>
      </CardContent>
    </Card>
  );
}
