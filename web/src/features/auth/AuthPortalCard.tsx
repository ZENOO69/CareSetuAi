import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LayoutDashboard,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useAuth } from '@/features/auth/useAuth';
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
    role: z.enum(['caregiver', 'coordinator', 'older_adult']),
    organization_name: z.string().min(2, 'Enter your household or company name.'),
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
  initialTab = 'login',
  onPageRouteSync = false,
}: {
  initialTab?: 'login' | 'register';
  onPageRouteSync?: boolean;
}) {
  const [internalTab, setInternalTab] = React.useState<'login' | 'register'>(initialTab);
  const [loginDest, setLoginDest] = React.useState<'dashboard' | 'my-day'>('dashboard');
  const [authError, setAuthError] = React.useState<string | null>(null);
  const { signIn, register: registerUser, account, logout } = useAuth();
  const addToast = useUIStore((s) => s.addToast);
  const navigate = useNavigate();
  const location = useLocation();

  const tab: 'login' | 'register' = onPageRouteSync
    ? location.pathname === '/register'
      ? 'register'
      : 'login'
    : internalTab;

  const switchPage = (nextTab: 'login' | 'register') => {
    setAuthError(null);
    if (onPageRouteSync) {
      navigate(nextTab === 'login' ? '/login' : '/register');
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
      role: 'caregiver',
      organization_name: 'Prajwalit & Roshan Home',
      preferred_language: 'en',
    },
  });

  const onLogin = loginForm.handleSubmit(async (values) => {
    setAuthError(null);
    try {
      const signedIn = await signIn(values.email, values.password);
      addToast({
        title: `Signed in as ${signedIn.full_name}`,
        description: `${signedIn.organization_name} · ${signedIn.role}`,
        variant: 'success',
      });
      const target =
        signedIn.role === 'older_adult' || loginDest === 'my-day' ? '/my-day' : '/dashboard';
      navigate(target);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  });

  const onRegister = registerForm.handleSubmit(async (values) => {
    setAuthError(null);
    try {
      const created = await registerUser({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        role: values.role,
        organization_name: values.organization_name.trim(),
        elder_name: values.elder_name?.trim() || null,
        phone_e164: values.phone_e164?.trim() || null,
        preferred_language: values.preferred_language,
      });
      addToast({
        title: 'Account created & credentials saved',
        description: `Stored with ${created.hash_algorithm}.`,
        variant: 'success',
      });
      navigate(created.role === 'older_adult' ? '/my-day' : '/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    }
  });

  return (
    <Card className="border-[var(--border-strong)] shadow-[var(--shadow-md)]">
      <CardHeader className="space-y-3 pb-4">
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
            className={`min-h-[44px] rounded-[var(--radius-sm)] px-3 text-sm font-semibold transition-colors cursor-pointer ${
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
            className={`min-h-[44px] rounded-[var(--radius-sm)] px-3 text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'register'
                ? 'bg-[var(--brand-primary)] text-[var(--text-inverse)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xl">
              {tab === 'login'
                ? 'Sign in to Elder Care AI'
                : 'Create organization or family account'}
            </CardTitle>
            <CardDescription>
              {tab === 'login'
                ? 'Sign in to open your responsive care dashboard on desktop or phone.'
                : 'Credentials are salted and hashed (PBKDF2-SHA256) in the database.'}
            </CardDescription>
          </div>
          <span className="rounded-full bg-[var(--bg-surface-muted)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
            Page {tab === 'login' ? '1' : '2'} of 2
          </span>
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
                Signed in as {account.full_name} ({account.organization_name})
              </span>
            </span>
            <Button size="sm" variant="outline" onClick={() => void logout()}>
              Sign out
            </Button>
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
              <Label htmlFor="auth-login-email">Email address</Label>
              <Input
                id="auth-login-email"
                type="email"
                autoComplete="email"
                placeholder="coordinator@eldercare.org"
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
              <Label htmlFor="auth-login-password">Password</Label>
              <Input
                id="auth-login-password"
                type="password"
                autoComplete="current-password"
                hasError={Boolean(loginForm.formState.errors.password)}
                {...loginForm.register('password')}
              />
              {loginForm.formState.errors.password && (
                <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auth-login-dest">Open after sign in</Label>
              <select
                id="auth-login-dest"
                value={loginDest}
                onChange={(e) => setLoginDest(e.target.value as 'dashboard' | 'my-day')}
                className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="dashboard">Elder Care AI Dashboard (Caregiver &amp; Family)</option>
                <option value="my-day">My Day View (Older Adult)</option>
              </select>
            </div>

            <Button
              type="submit"
              size="lg"
              className="min-h-[48px] w-full"
              isLoading={loginForm.formState.isSubmitting}
              loadingLabel="Signing in..."
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign In &amp; Open Dashboard</span>
            </Button>
          </form>
        ) : (
          <form onSubmit={onRegister} className="space-y-3.5" noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="auth-reg-name">Full name</Label>
                <Input
                  id="auth-reg-name"
                  placeholder="Prajwalit"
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
                <Label htmlFor="auth-reg-org">Organization / Household</Label>
                <Input
                  id="auth-reg-org"
                  placeholder="Elder Care Operations"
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
                <Label htmlFor="auth-reg-email">Email address</Label>
                <Input
                  id="auth-reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="prajwalit@eldercare.org"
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
                <Label htmlFor="auth-reg-phone">Phone (optional, E.164)</Label>
                <Input
                  id="auth-reg-phone"
                  type="tel"
                  placeholder="+919822001122"
                  {...registerForm.register('phone_e164')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="auth-reg-role">Role</Label>
                <select
                  id="auth-reg-role"
                  {...registerForm.register('role')}
                  className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                >
                  <option value="caregiver">Family Caregiver</option>
                  <option value="coordinator">Company Coordinator</option>
                  <option value="older_adult">Older Adult</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="auth-reg-lang">Language</Label>
                <select
                  id="auth-reg-lang"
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
              <Label htmlFor="auth-reg-elder">Older adult name (optional, e.g. Dadaji)</Label>
              <Input
                id="auth-reg-elder"
                placeholder="Dadaji"
                {...registerForm.register('elder_name')}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="auth-reg-pw">Password</Label>
                <Input
                  id="auth-reg-pw"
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
                <Label htmlFor="auth-reg-confirm">Confirm password</Label>
                <Input
                  id="auth-reg-confirm"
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
              size="lg"
              className="min-h-[48px] w-full"
              isLoading={registerForm.formState.isSubmitting}
              loadingLabel="Creating account..."
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Create Account &amp; Store Credentials</span>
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

          <Button asChild variant="ghost" size="sm" className="min-h-[44px]">
            <Link to="/dashboard">
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>Open Dashboard</span>
            </Link>
          </Button>
        </nav>
      </CardContent>
    </Card>
  );
}
