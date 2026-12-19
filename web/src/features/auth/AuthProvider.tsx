import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '@/services/firebase/config';
import {
  logoutUser,
  registerWithEmail,
  signInWithEmail,
  subscribeToAuthChanges,
} from '@/services/firebase/auth';
import { AuthContext, type AuthContextValue } from './useAuth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = React.useState<User | null>(null);
  const [isLoading, setIsLoading] = React.useState(isFirebaseConfigured);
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

  const handleLogout = React.useCallback(async () => {
    await logoutUser();
    queryClient.clear();
  }, [queryClient]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isConfigured: isFirebaseConfigured,
      signIn: signInWithEmail,
      register: registerWithEmail,
      logout: handleLogout,
    }),
    [user, isLoading, handleLogout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
