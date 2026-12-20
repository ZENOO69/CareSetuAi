import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from 'firebase/auth';
import {
  authenticateFirebaseSession,
  fetchCurrentAccount,
  loginAccount,
  registerAccount,
} from '@/api/client';
import { isFirebaseConfigured } from '@/services/firebase/config';
import {
  logoutUser,
  registerWithEmail,
  signInWithEmail,
  subscribeToAuthChanges,
} from '@/services/firebase/auth';
import { useUIStore } from '@/stores/uiStore';
import type { AccountSummaryOut, RegisterRequest } from '@/types/domain';
import { AuthContext, type AuthContextValue, type PortalRole } from './useAuth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = React.useState<User | null>(null);
  const existingToken = useUIStore((s) => s.sessionToken);
  const account = useUIStore((s) => s.sessionAccount);
  const [isLoading, setIsLoading] = React.useState(
    isFirebaseConfigured || Boolean(existingToken && !account),
  );
  const setSession = useUIStore((s) => s.setSession);
  const clearSession = useUIStore((s) => s.clearSession);
  const previousUidRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const tokenOnBoot = useUIStore.getState().sessionToken;
    const acctOnBoot = useUIStore.getState().sessionAccount;
    if (tokenOnBoot && !acctOnBoot && !isFirebaseConfigured) {
      void fetchCurrentAccount()
        .then((resolved) => setSession(tokenOnBoot, resolved))
        .catch(() => clearSession())
        .finally(() => setIsLoading(false));
    }
  }, [clearSession, setSession]);

  React.useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((nextUser) => {
      const nextUid = nextUser?.uid ?? null;
      if (previousUidRef.current !== nextUid) {
        queryClient.clear();
        previousUidRef.current = nextUid;
      }
      setUser(nextUser);
      if (nextUser && !useUIStore.getState().sessionAccount) {
        void nextUser
          .getIdToken()
          .then(async (idToken) => {
            useUIStore.setState({ sessionToken: idToken });
            const resolved = await fetchCurrentAccount();
            setSession(idToken, resolved);
          })
          .catch(() => {
            return;
          })
          .finally(() => setIsLoading(false));
      } else {
        setIsLoading(false);
      }
    });
    return unsubscribe;
  }, [queryClient, setSession]);

  const handleSignIn = React.useCallback(
    async (
      email: string,
      password: string,
      expectedPortal?: PortalRole,
    ): Promise<AccountSummaryOut> => {
      if (isFirebaseConfigured) {
        const fbUser = await signInWithEmail(email, password);
        const idToken = await fbUser.getIdToken();
        useUIStore.setState({ sessionToken: idToken });
        try {
          const res = await authenticateFirebaseSession({
            expected_portal: expectedPortal ?? null,
            role: expectedPortal ?? 'caregiver',
            organization_name: 'Prajwalit & Roshan Home',
            preferred_language: 'en',
          });
          await fbUser.getIdToken(true).catch(() => undefined);
          setSession(res.access_token || idToken, res.account);
          queryClient.clear();
          return res.account;
        } catch (err) {
          await logoutUser();
          clearSession();
          throw err;
        }
      }

      const res = await loginAccount({
        email,
        password,
        expected_portal: expectedPortal ?? null,
      });
      setSession(res.access_token, res.account);
      queryClient.clear();
      return res.account;
    },
    [clearSession, queryClient, setSession],
  );

  const handleRegister = React.useCallback(
    async (payload: RegisterRequest): Promise<AccountSummaryOut> => {
      if (isFirebaseConfigured) {
        const fbUser = await registerWithEmail(
          payload.full_name,
          payload.email,
          payload.password,
        );
        const idToken = await fbUser.getIdToken();
        useUIStore.setState({ sessionToken: idToken });
        const expectedPortal: PortalRole =
          payload.role === 'older_adult' ? 'older_adult' : 'caregiver';
        try {
          const res = await authenticateFirebaseSession({
            expected_portal: expectedPortal,
            full_name: payload.full_name,
            role: payload.role,
            organization_name: payload.organization_name,
            household_id: payload.household_id ?? null,
            elder_name: payload.elder_name ?? null,
            phone_e164: payload.phone_e164 ?? null,
            preferred_language: payload.preferred_language ?? 'en',
          });
          await fbUser.getIdToken(true).catch(() => undefined);
          setSession(res.access_token || idToken, res.account);
          queryClient.clear();
          return res.account;
        } catch (err) {
          await logoutUser();
          clearSession();
          throw err;
        }
      }

      const res = await registerAccount(payload);
      setSession(res.access_token, res.account);
      queryClient.clear();
      return res.account;
    },
    [clearSession, queryClient, setSession],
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
