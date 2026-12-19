import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Container } from '@/components/ui/Container';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Skeleton } from '@/components/ui/Skeleton';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { CaretakerGate } from '@/features/auth/CaretakerGate';
import { RoleGuard } from '@/features/auth/RoleGuard';
import { EmergencyOverlay } from '@/features/safety/EmergencyOverlay';
import { DEFAULT_HOUSEHOLD_ID } from '@/features/tasks/useTodayPlan';
import { useEmergencyRealtimeEffect, useIndiaClockEffect } from '@/hooks/useIndiaClock';
import { useThemeEffect } from '@/hooks/useTheme';
import { AppLayout } from '@/layouts/AppLayout';
import { CaregiverAuthPage } from '@/pages/public/CaregiverAuthPage';
import { ElderAuthPage } from '@/pages/public/ElderAuthPage';
import { LandingPage } from '@/pages/public/LandingPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { NotFoundPage } from '@/pages/public/NotFoundPage';
import { RegisterPage } from '@/pages/public/RegisterPage';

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
const ConsumerPortalPage = React.lazy(() =>
  import('@/pages/public/ConsumerPortalPage').then((m) => ({ default: m.ConsumerPortalPage })),
);
const EmergencyCenterPage = React.lazy(() =>
  import('@/features/safety/EmergencyCenterPage').then((m) => ({
    default: m.EmergencyCenterPage,
  })),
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
  useIndiaClockEffect();
  useEmergencyRealtimeEffect(DEFAULT_HOUSEHOLD_ID);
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

function CaregiverRoute({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRoles={['caregiver', 'coordinator']}>
      <CaretakerGate>{children}</CaretakerGate>
    </RoleGuard>
  );
}

export function AppRoutes() {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  return (
    <React.Suspense fallback={<PageFallback />}>
      <motion.div
        key={location.pathname}
        initial={shouldReduceMotion ? false : { y: 8 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
      >
        <Routes location={location}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/elder" element={<ElderAuthPage initialTab="login" />} />
          <Route path="/elder/login" element={<ElderAuthPage initialTab="login" />} />
          <Route path="/register/elder" element={<ElderAuthPage initialTab="register" />} />
          <Route path="/login/caregiver" element={<CaregiverAuthPage initialTab="login" />} />
          <Route path="/login/caretaker" element={<CaregiverAuthPage initialTab="login" />} />
          <Route path="/caregiver/login" element={<CaregiverAuthPage initialTab="login" />} />
          <Route path="/register/caregiver" element={<CaregiverAuthPage initialTab="register" />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/consumer" element={<ConsumerPortalPage />} />

          <Route path="/elder" element={<CaretakerGate><MyDayView /></CaretakerGate>} />
          <Route path="/my-day" element={<CaretakerGate><MyDayView /></CaretakerGate>} />
          <Route path="/wellness" element={<CaretakerGate><WellnessDiaryPage /></CaretakerGate>} />

          <Route path="/onboarding" element={<CaregiverRoute><OnboardingPage /></CaregiverRoute>} />
          <Route path="/dashboard" element={<CaregiverRoute><DashboardPage /></CaregiverRoute>} />
          <Route path="/family" element={<CaregiverRoute><FamilyHubPage /></CaregiverRoute>} />
          <Route path="/schedule" element={<CaregiverRoute><SchedulePage /></CaregiverRoute>} />
          <Route path="/history" element={<CaregiverRoute><HistoryPage /></CaregiverRoute>} />
          <Route path="/emergencies" element={<CaregiverRoute><EmergencyCenterPage /></CaregiverRoute>} />
          <Route path="/database" element={<CaregiverRoute><DatabaseConsolePage /></CaregiverRoute>} />
          <Route path="/caregiver" element={<CaregiverRoute><TodayView /></CaregiverRoute>} />
          <Route path="/today" element={<CaregiverRoute><TodayView /></CaregiverRoute>} />
          <Route path="/handovers" element={<CaregiverRoute><HandoversView /></CaregiverRoute>} />

          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/showcase" element={<ShowcasePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </motion.div>
    </React.Suspense>
  );
}

export function App() {
  return (
    <ErrorBoundary fallbackTitle="Elder Care AI encountered an unexpected error">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <ThemeInitializer />
            <EmergencyOverlay householdId={DEFAULT_HOUSEHOLD_ID} />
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
