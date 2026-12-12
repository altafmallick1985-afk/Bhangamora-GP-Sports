import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { SchoolInfo } from '../data/schools';
import { getAdminCredentialsRequired } from '../lib/accessControl';
import { auth, checkIsAuthorizedAdmin, googleProvider } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminChecking: boolean;
  authBusy: boolean;
  authError: string | null;
  // Admin Login ID + Password gate (held in React memory only)
  adminCredentialsRequired: boolean;
  adminCredentialsLoading: boolean;
  adminCredentialsVerified: boolean;
  setAdminCredentialsVerified: (verified: boolean) => void;
  refreshAdminAccessConfig: () => Promise<void>;
  // School-wise Entry Login session (held in React memory only)
  authenticatedSchool: SchoolInfo | null;
  authenticatedSchoolTokenId: string | null;
  setSchoolSession: (school: SchoolInfo, tokenId: string) => void;
  logoutSchool: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [adminCredentialsRequired, setAdminCredentialsRequired] = useState(false);
  const [adminCredentialsLoading, setAdminCredentialsLoading] = useState(true);
  const [adminCredentialsVerified, setAdminCredentialsVerified] = useState(false);
  const [authenticatedSchool, setAuthenticatedSchool] = useState<SchoolInfo | null>(null);
  const [authenticatedSchoolTokenId, setAuthenticatedSchoolTokenId] = useState<string | null>(null);

  const refreshAdminAccessConfig = useCallback(async () => {
    setAdminCredentialsLoading(true);
    try {
      const required = await getAdminCredentialsRequired();
      setAdminCredentialsRequired(required);
    } catch {
      setAdminCredentialsRequired(false);
    } finally {
      setAdminCredentialsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAdminAccessConfig();
  }, [refreshAdminAccessConfig]);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdmin(false);
        setAdminChecking(false);
        setAdminCredentialsVerified(false);
        return;
      }

      setAdminChecking(true);
      try {
        const authorized = await checkIsAuthorizedAdmin(nextUser);
        if (active) {
          setIsAdmin(authorized);
        }
      } catch {
        if (active) {
          setIsAdmin(false);
        }
      } finally {
        if (active) {
          setAdminChecking(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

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

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setIsAdmin(false);
      setAdminCredentialsVerified(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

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

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        adminChecking,
        authBusy,
        authError,
        adminCredentialsRequired,
        adminCredentialsLoading,
        adminCredentialsVerified,
        setAdminCredentialsVerified,
        refreshAdminAccessConfig,
        authenticatedSchool,
        authenticatedSchoolTokenId,
        setSchoolSession,
        logoutSchool,
        signInWithGoogle,
        signOutUser,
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
