import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from 'firebase/auth';
import { loginAccount, registerAccount } from '@/api/client';
import { isFirebaseConfigured } from '@/services/firebase/config';
import { logoutUser, subscribeToAuthChanges } from '@/services/firebase/auth';
import { useUIStore } from '@/stores/uiStore';
import type { AccountSummaryOut, RegisterRequest } from '@/types/domain';
import { AuthContext, type AuthContextValue } from './useAuth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = React.useState<User | null>(null);
  const [isLoading, setIsLoading] = React.useState(isFirebaseConfigured);
  const account = useUIStore((s) => s.sessionAccount);
  const setSession = useUIStore((s) => s.setSession);
  const clearSession = useUIStore((s) => s.clearSession);
  const previousUidRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((nextUser) => {
      const nextUid = nextUser?.uid ?? null;
      if (previousUidRef.current !== nextUid) {
        queryClient.clear();
        previousUidRef.current = nextUid;
      }
      setUser(nextUser);
      setIsLoading(false);
    });
    return unsubscribe;
  }, [queryClient]);

  const handleSignIn = React.useCallback(
    async (email: string, password: string): Promise<AccountSummaryOut> => {
      const res = await loginAccount({ email, password });
      setSession(res.access_token, res.account);
      queryClient.clear();
      return res.account;
    },
    [queryClient, setSession],
  );

  const handleRegister = React.useCallback(
    async (payload: RegisterRequest): Promise<AccountSummaryOut> => {
      const res = await registerAccount(payload);
      setSession(res.access_token, res.account);
      queryClient.clear();
      return res.account;
    },
    [queryClient, setSession],
  );

  const handleLogout = React.useCallback(async () => {
    clearSession();
    await logoutUser();
    queryClient.clear();
  }, [clearSession, queryClient]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      account,
      isAuthenticated: Boolean(account || user),
      isLoading,
      isConfigured: isFirebaseConfigured,
      signIn: handleSignIn,
      register: handleRegister,
      logout: handleLogout,
    }),
    [user, account, isLoading, handleSignIn, handleRegister, handleLogout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
