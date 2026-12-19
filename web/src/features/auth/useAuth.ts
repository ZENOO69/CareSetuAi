import * as React from 'react';
import type { User } from 'firebase/auth';
import type { AccountSummaryOut, RegisterRequest } from '@/types/domain';

export type PortalRole = 'older_adult' | 'caregiver';

export interface AuthContextValue {
  user: User | null;
  account: AccountSummaryOut | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  signIn: (
    email: string,
    password: string,
    expectedPortal?: PortalRole,
  ) => Promise<AccountSummaryOut>;
  register: (payload: RegisterRequest) => Promise<AccountSummaryOut>;
  logout: () => Promise<void>;
}

export const AuthContext = React.createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
