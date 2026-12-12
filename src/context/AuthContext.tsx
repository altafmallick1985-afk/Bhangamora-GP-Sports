import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { SchoolInfo } from '../data/schools';
import {
  fetchAdminConsoleAuthStatus,
  logoutAdminConsoleSessionApi,
  saveAdminConsolePasswordApi,
  unlockAdminConsoleWithPasswordApi,
} from '../lib/adminConsoleAuth';
import { auth, checkIsAuthorizedAdmin, googleProvider } from '../lib/firebase';

export interface AdminAuthActionResult {
  ok: boolean;
  error?: string;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminChecking: boolean;
  // Server-verified password-only Admin Console session (held in React memory only)
  adminConsolePasswordSet: boolean;
  adminConsoleStatusLoading: boolean;
  adminConsoleToken: string | null;
  adminConsoleUnlocked: boolean;
  authBusy: boolean;
  authError: string | null;
  // School-wise Entry Login session (held in React memory only)
  authenticatedSchool: SchoolInfo | null;
  authenticatedSchoolTokenId: string | null;
  setSchoolSession: (school: SchoolInfo, tokenId: string) => void;
  logoutSchool: () => void;
  unlockAdminConsoleWithPassword: (password: string) => Promise<AdminAuthActionResult>;
  saveAdminConsolePassword: (
    password: string,
    confirmPassword: string,
    panelToken?: string | null,
  ) => Promise<AdminAuthActionResult>;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: (panelToken?: string | null) => Promise<void>;
  fullSignOutGoogle: (panelToken?: string | null) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);

  const [adminConsolePasswordSet, setAdminConsolePasswordSet] = useState(false);
  const [adminConsoleStatusLoading, setAdminConsoleStatusLoading] = useState(false);
  const [adminConsoleToken, setAdminConsoleToken] = useState<string | null>(null);
  const adminConsoleTokenRef = useRef<string | null>(null);
  const adminConsolePasswordSetRef = useRef(false);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [authenticatedSchool, setAuthenticatedSchool] = useState<SchoolInfo | null>(null);
  const [authenticatedSchoolTokenId, setAuthenticatedSchoolTokenId] = useState<string | null>(null);

  // Monotonic epoch prevents stale async admin checks from overriding sign-out state
  const authEpochRef = useRef(0);

  const updateConsoleToken = useCallback((token: string | null) => {
    adminConsoleTokenRef.current = token;
    setAdminConsoleToken(token);
  }, []);

  const updatePasswordSet = useCallback((value: boolean) => {
    adminConsolePasswordSetRef.current = value;
    setAdminConsolePasswordSet(value);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      const currentEpoch = ++authEpochRef.current;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdmin(false);
        setAdminChecking(false);
        setAdminConsoleStatusLoading(false);
        updatePasswordSet(false);
        updateConsoleToken(null);
        return;
      }

      setAdminChecking(true);
      setAdminConsoleStatusLoading(true);
      try {
        const authorized = await checkIsAuthorizedAdmin(nextUser);
        if (!active || authEpochRef.current !== currentEpoch) return;
        setIsAdmin(authorized);
        setAdminChecking(false);

        if (!authorized) {
          updatePasswordSet(false);
          updateConsoleToken(null);
          setAdminConsoleStatusLoading(false);
          return;
        }

        try {
          const status = await fetchAdminConsoleAuthStatus(adminConsoleTokenRef.current);
          if (!active || authEpochRef.current !== currentEpoch) return;
          updatePasswordSet(status.passwordSet);
          if (!status.unlocked) {
            updateConsoleToken(null);
          }
        } catch (statusErr) {
          console.error('Admin console status fetch error:', statusErr);
          if (!active || authEpochRef.current !== currentEpoch) return;
          updatePasswordSet(false);
          updateConsoleToken(null);
        } finally {
          if (active && authEpochRef.current === currentEpoch) {
            setAdminConsoleStatusLoading(false);
          }
        }
      } catch {
        if (active && authEpochRef.current === currentEpoch) {
          setIsAdmin(false);
          setAdminChecking(false);
          setAdminConsoleStatusLoading(false);
          updatePasswordSet(false);
          updateConsoleToken(null);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [updateConsoleToken, updatePasswordSet]);

  const unlockAdminConsoleWithPassword = useCallback(
    async (password: string): Promise<AdminAuthActionResult> => {
      if (!password || password.length === 0) {
        return { ok: false, error: 'Please enter the Admin Password.' };
      }

      setAuthBusy(true);
      setAuthError(null);
      try {
        const result = await unlockAdminConsoleWithPasswordApi(password);
        updatePasswordSet(result.passwordSet);
        updateConsoleToken(result.consoleToken);
        return { ok: true };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Incorrect Admin Password. Please try again.';
        setAuthError(message);
        return { ok: false, error: message };
      } finally {
        setAuthBusy(false);
      }
    },
    [updateConsoleToken, updatePasswordSet],
  );

  const saveAdminConsolePassword = useCallback(
    async (
      password: string,
      confirmPassword: string,
      panelToken?: string | null,
    ): Promise<AdminAuthActionResult> => {
      try {
        const result = await saveAdminConsolePasswordApi({
          password,
          confirmPassword,
          consoleToken: adminConsoleTokenRef.current,
          panelToken: panelToken ?? null,
        });
        updatePasswordSet(result.passwordSet);
        updateConsoleToken(result.consoleToken);
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to save Admin Login Password.',
        };
      }
    },
    [updateConsoleToken, updatePasswordSet],
  );

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authentication failed';
      setAuthError(message);
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const fullSignOutGoogle = useCallback(
    async (panelToken?: string | null) => {
      authEpochRef.current += 1;
      setAuthBusy(true);
      setAuthError(null);

      const currentConsoleToken = adminConsoleTokenRef.current;
      updateConsoleToken(null);
      updatePasswordSet(false);
      setUser(null);
      setIsAdmin(false);
      setAdminChecking(false);
      setAdminConsoleStatusLoading(false);

      if (currentConsoleToken || panelToken) {
        void logoutAdminConsoleSessionApi(currentConsoleToken, panelToken ?? null);
      }

      try {
        await Promise.race([
          signOut(auth),
          new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
        ]);
      } catch (error) {
        console.error('Firebase signOut error:', error);
      } finally {
        updateConsoleToken(null);
        updatePasswordSet(false);
        setUser(null);
        setIsAdmin(false);
        setAdminChecking(false);
        setAdminConsoleStatusLoading(false);
        setAuthBusy(false);
      }
    },
    [updateConsoleToken, updatePasswordSet],
  );

  // When an Admin Login Password has been configured in Admin Panel, signing out
  // locks the Admin Console and revokes server session tokens so the next login
  // requires ONLY the Admin Password (no Google popup).
  const signOutUser = useCallback(
    async (panelToken?: string | null) => {
      if (adminConsolePasswordSetRef.current && auth.currentUser) {
        setAuthBusy(true);
        setAuthError(null);
        const currentConsoleToken = adminConsoleTokenRef.current;
        updateConsoleToken(null);
        try {
          await Promise.race([
            logoutAdminConsoleSessionApi(currentConsoleToken, panelToken ?? null),
            new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
          ]);
        } finally {
          updateConsoleToken(null);
          setAuthBusy(false);
        }
        return;
      }

      await fullSignOutGoogle(panelToken);
    },
    [fullSignOutGoogle, updateConsoleToken],
  );

  const setSchoolSession = useCallback((school: SchoolInfo, tokenId: string) => {
    setAuthenticatedSchool(school);
    setAuthenticatedSchoolTokenId(tokenId);
  }, []);

  const logoutSchool = useCallback(() => {
    setAuthenticatedSchool(null);
    setAuthenticatedSchoolTokenId(null);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const adminConsoleUnlocked = Boolean(
    authReady &&
      !adminChecking &&
      !adminConsoleStatusLoading &&
      user &&
      isAdmin &&
      (!adminConsolePasswordSet || Boolean(adminConsoleToken)),
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        adminChecking,
        adminConsolePasswordSet,
        adminConsoleStatusLoading,
        adminConsoleToken,
        adminConsoleUnlocked,
        authBusy,
        authError,
        authenticatedSchool,
        authenticatedSchoolTokenId,
        setSchoolSession,
        logoutSchool,
        unlockAdminConsoleWithPassword,
        saveAdminConsolePassword,
        signInWithGoogle,
        signOutUser,
        fullSignOutGoogle,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
