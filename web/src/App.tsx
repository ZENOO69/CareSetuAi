import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { HandoversView } from '@/features/caregiver/HandoversView';
import { TodayView } from '@/features/caregiver/TodayView';
import { MyDayView } from '@/features/elder/MyDayView';
import { FamilyHubPage } from '@/features/family/FamilyHubPage';
import { useThemeEffect } from '@/hooks/useTheme';
import { AppLayout } from '@/layouts/AppLayout';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { ShowcasePage } from '@/pages/ShowcasePage';
import { LandingPage } from '@/pages/public/LandingPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { NotFoundPage } from '@/pages/public/NotFoundPage';
import { RegisterPage } from '@/pages/public/RegisterPage';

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

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/elder" element={<MyDayView />} />
      <Route path="/my-day" element={<MyDayView />} />
      <Route path="/family" element={<FamilyHubPage />} />
      <Route path="/caregiver" element={<TodayView />} />
      <Route path="/today" element={<TodayView />} />
      <Route path="/handovers" element={<HandoversView />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/showcase" element={<ShowcasePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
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
