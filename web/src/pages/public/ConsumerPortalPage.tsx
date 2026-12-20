import { Navigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/useAuth';
import { ElderAuthPage } from '@/pages/public/ElderAuthPage';

export function ConsumerPortalPage() {
  const { account, isAuthenticated } = useAuth();
  if (isAuthenticated && account?.role === 'older_adult') {
    return <Navigate to="/my-day" replace />;
  }
  return <ElderAuthPage initialTab="login" />;
}
