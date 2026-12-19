import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Container } from '@/components/ui/Container';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Skeleton } from '@/components/ui/Skeleton';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useThemeEffect } from '@/hooks/useTheme';
import { AppLayout } from '@/layouts/AppLayout';

const LandingPage = React.lazy(() =>
  import('@/pages/public/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const LoginPage = React.lazy(() =>
  import('@/pages/public/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = React.lazy(() =>
  import('@/pages/public/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const NotFoundPage = React.lazy(() =>
  import('@/pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const OnboardingPage = React.lazy(() =>
  import('@/pages/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const DashboardPage = React.lazy(() =>
  import('@/features/caregiver/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const TodayView = React.lazy(() =>
  import('@/features/caregiver/TodayView').then((m) => ({ default: m.TodayView })),
);
const SchedulePage = React.lazy(() =>
  import('@/features/caregiver/SchedulePage').then((m) => ({ default: m.SchedulePage })),
);
const HandoversView = React.lazy(() =>
  import('@/features/caregiver/HandoversView').then((m) => ({ default: m.HandoversView })),
);
const MyDayView = React.lazy(() =>
  import('@/features/elder/MyDayView').then((m) => ({ default: m.MyDayView })),
);
const FamilyHubPage = React.lazy(() =>
  import('@/features/family/FamilyHubPage').then((m) => ({ default: m.FamilyHubPage })),
);
const HistoryPage = React.lazy(() =>
  import('@/features/family/HistoryPage').then((m) => ({ default: m.HistoryPage })),
);
const WellnessDiaryPage = React.lazy(() =>
  import('@/features/ai/WellnessDiaryPage').then((m) => ({ default: m.WellnessDiaryPage })),
);
const DatabaseConsolePage = React.lazy(() =>
  import('@/features/system/DatabaseConsolePage').then((m) => ({ default: m.DatabaseConsolePage })),
);
const SettingsPage = React.lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const ShowcasePage = React.lazy(() =>
  import('@/pages/ShowcasePage').then((m) => ({ default: m.ShowcasePage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
    },
  },
});

function ThemeInitializer() {
  useThemeEffect();
  return null;
}

function PageFallback() {
  return (
    <Container size="default" className="space-y-4 py-4" aria-label="Loading page">
      <Skeleton className="h-10 w-1/3" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-24 w-full" />
    </Container>
  );
}

export function AppRoutes() {
  return (
    <React.Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/elder" element={<MyDayView />} />
        <Route path="/my-day" element={<MyDayView />} />
        <Route path="/family" element={<FamilyHubPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/wellness" element={<WellnessDiaryPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/database" element={<DatabaseConsolePage />} />
        <Route path="/caregiver" element={<TodayView />} />
        <Route path="/today" element={<TodayView />} />
        <Route path="/handovers" element={<HandoversView />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/showcase" element={<ShowcasePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </React.Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary fallbackTitle="CareSetu AI encountered an unexpected error">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <ThemeInitializer />
            <AppLayout>
              <AppRoutes />
            </AppLayout>
            <ToastViewport />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
