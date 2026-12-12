import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { SchoolInfo } from '../data/schools';
import {
  fetchAdminConsoleAuthStatus,
  issueConsoleSessionFromPasswordLoginApi,
  logoutAdminConsoleSessionApi,
  saveAdminConsolePasswordApi,
  unlockAdminConsoleWithPasswordApi,
} from '../lib/adminConsoleAuth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  checkIsAuthorizedAdmin,
  googleProvider,
} from '../lib/firebase';

export interface AdminAuthActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  firebaseSynced?: boolean;
  needsEnableProvider?: boolean;
  requiresRecentLogin?: boolean;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminChecking: boolean;
  hasPasswordProvider: boolean;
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
  signInWithAdminPassword: (password: string) => Promise<AdminAuthActionResult>;
  saveAdminConsolePassword: (
    password: string,
    confirmPassword: string,
    panelToken?: string | null,
    currentPassword?: string,
  ) => Promise<AdminAuthActionResult>;
  sendAdminPasswordReset: () => Promise<AdminAuthActionResult>;
  signInWithGoogle: () => Promise<AdminAuthActionResult>;
  signOutUser: (panelToken?: string | null) => Promise<void>;
  fullSignOutGoogle: (panelToken?: string | null) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (msg.includes('PASSWORD_LOGIN_DISABLED') || msg.includes('operation-not-allowed')) {
    return 'auth/operation-not-allowed';
  }
  if (msg.includes('unauthorized-domain')) {
    return 'auth/unauthorized-domain';
  }
  return '';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);
  const [hasPasswordProvider, setHasPasswordProvider] = useState(false);

  const [adminConsolePasswordSet, setAdminConsolePasswordSet] = useState(false);
  const [adminConsoleStatusLoading, setAdminConsoleStatusLoading] = useState(false);
  const [adminConsoleToken, setAdminConsoleToken] = useState<string | null>(null);
  const adminConsoleTokenRef = useRef<string | null>(null);
  const adminConsolePasswordSetRef = useRef(false);
  const hasPasswordProviderRef = useRef(false);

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

  const syncPasswordProviderFlag = useCallback((targetUser: User | null) => {
    const linked = Boolean(
      targetUser?.providerData.some((provider) => provider.providerId === 'password'),
    );
    hasPasswordProviderRef.current = linked;
    setHasPasswordProvider(linked);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      const currentEpoch = ++authEpochRef.current;
      setUser(nextUser);
      syncPasswordProviderFlag(nextUser);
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
          if (status.unlocked && status.consoleToken) {
            updateConsoleToken(status.consoleToken);
          } else if (!status.unlocked && !adminConsoleTokenRef.current) {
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
  }, [syncPasswordProviderFlag, updateConsoleToken, updatePasswordSet]);

  const signInWithAdminPassword = useCallback(
    async (password: string): Promise<AdminAuthActionResult> => {
      if (!password || password.length === 0) {
        return { ok: false, error: 'Please enter the Admin Password.' };
      }

      setAuthBusy(true);
      setAuthError(null);
      try {
        // Case 1: Current browser still has a locked Google admin session before Firebase password was linked
        if (
          auth.currentUser &&
          isAdmin &&
          !hasPasswordProviderRef.current &&
          adminConsolePasswordSetRef.current
        ) {
          const result = await unlockAdminConsoleWithPasswordApi(password);
          updatePasswordSet(result.passwordSet);
          updateConsoleToken(result.consoleToken);

          // Automatically link this verified password to Firebase Auth in the background so it works on all deployed/mobile browsers!
          const currentUser = auth.currentUser;
          if (currentUser && currentUser.email && password.length >= 6) {
            try {
              const cred = EmailAuthProvider.credential(currentUser.email, password);
              await linkWithCredential(currentUser, cred);
              syncPasswordProviderFlag(auth.currentUser);
            } catch {
              // Silent fallback: admin can also re-save once in Admin Panel if recent-login is required
            }
          }
          return { ok: true };
        }

        // Case 2: Standard Firebase Email/Password sign-in (works on deployed URLs, mobile, and all browsers!)
        if (password.length < 6 || password.length > 128) {
          return {
            ok: false,
            error: 'Please enter a valid Admin Password (at least 6 characters).',
          };
        }

        const credential = await signInWithEmailAndPassword(
          auth,
          BOOTSTRAPPED_ADMIN_EMAIL,
          password,
        );
        syncPasswordProviderFlag(credential.user);

        try {
          const session = await issueConsoleSessionFromPasswordLoginApi();
          updatePasswordSet(true);
          updateConsoleToken(session.consoleToken);
        } catch (sessionErr) {
          console.error('Console session issue error:', sessionErr);
        }

        return { ok: true };
      } catch (error) {
        const code = extractFirebaseErrorCode(error);
        let friendlyError =
          error instanceof Error ? error.message : 'Incorrect Admin Password. Please try again.';
        if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
          friendlyError =
            'Email/Password sign-in is turned OFF in Firebase Console. Enable it once so password login works on deployed URLs and mobile browsers.';
        } else if (code === 'auth/too-many-requests') {
          friendlyError = 'Too many failed attempts. Please wait a few minutes and try again.';
        } else if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found'
        ) {
          friendlyError =
            'Incorrect Admin Password. If you have not linked your password yet, tap "First-time password setup or forgot password?" below to set it.';
        }
        setAuthError(friendlyError);
        return { ok: false, error: friendlyError, code };
      } finally {
        setAuthBusy(false);
      }
    },
    [isAdmin, syncPasswordProviderFlag, updateConsoleToken, updatePasswordSet],
  );

  const saveAdminConsolePassword = useCallback(
    async (
      password: string,
      confirmPassword: string,
      panelToken?: string | null,
      currentPassword?: string,
    ): Promise<AdminAuthActionResult> => {
      try {
        // 1. Save server-verified scrypt hash
        const result = await saveAdminConsolePasswordApi({
          password,
          confirmPassword,
          consoleToken: adminConsoleTokenRef.current,
          panelToken: panelToken ?? null,
        });
        updatePasswordSet(result.passwordSet);
        updateConsoleToken(result.consoleToken);

        // 2. Link or update Firebase Auth password so it works on all deployed & mobile browsers
        const currentUser = auth.currentUser;
        if (!currentUser || !currentUser.email) {
          return { ok: true, firebaseSynced: false };
        }

        const alreadyLinked = currentUser.providerData.some(
          (provider) => provider.providerId === 'password',
        );

        try {
          if (!alreadyLinked) {
            const cred = EmailAuthProvider.credential(currentUser.email, password);
            try {
              await linkWithCredential(currentUser, cred);
            } catch (linkErr) {
              const linkCode = extractFirebaseErrorCode(linkErr);
              if (linkCode === 'auth/requires-recent-login') {
                // Re-authenticate the existing Google owner session once and immediately link the password
                await reauthenticateWithPopup(currentUser, googleProvider);
                await linkWithCredential(currentUser, cred);
              } else if (linkCode === 'auth/provider-already-linked') {
                await updatePassword(currentUser, password);
              } else {
                throw linkErr;
              }
            }
          } else {
            if (currentPassword && currentPassword.length > 0) {
              const reauthCred = EmailAuthProvider.credential(currentUser.email, currentPassword);
              await reauthenticateWithCredential(currentUser, reauthCred);
            }
            await updatePassword(currentUser, password);
          }

          await currentUser.reload();
          syncPasswordProviderFlag(auth.currentUser);
          return { ok: true, firebaseSynced: true };
        } catch (fbErr) {
          const code = extractFirebaseErrorCode(fbErr);
          if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
            return {
              ok: true,
              firebaseSynced: false,
              needsEnableProvider: true,
              code,
            };
          }
          if (code === 'auth/requires-recent-login') {
            return {
              ok: true,
              firebaseSynced: false,
              requiresRecentLogin: true,
              code,
            };
          }
          if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
            return {
              ok: false,
              code,
              error: 'Current Admin Password is incorrect.',
            };
          }
          return {
            ok: false,
            code,
            error:
              fbErr instanceof Error
                ? fbErr.message
                : 'Could not sync Admin Password with Firebase Authentication.',
          };
        }
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Failed to save Admin Login Password.',
        };
      }
    },
    [syncPasswordProviderFlag, updateConsoleToken, updatePasswordSet],
  );

  const sendAdminPasswordReset = useCallback(async (): Promise<AdminAuthActionResult> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, BOOTSTRAPPED_ADMIN_EMAIL);
      return { ok: true };
    } catch (error) {
      const code = extractFirebaseErrorCode(error);
      let friendlyError = 'Could not send password setup/reset email. Please try again.';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        friendlyError =
          'Email/Password sign-in is turned OFF in Firebase Console. Enable it first using the link below.';
      }
      setAuthError(friendlyError);
      return { ok: false, error: friendlyError, code };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AdminAuthActionResult> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      syncPasswordProviderFlag(result.user);
      return { ok: true };
    } catch (error) {
      const code = extractFirebaseErrorCode(error);
      let message = error instanceof Error ? error.message : 'Authentication failed.';
      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        message = `Use "Send Setup / Reset Link" above to set your password directly on this deployed domain (${host}) without needing Google sign-in.`;
      }
      setAuthError(message);
      return { ok: false, error: message, code };
    } finally {
      setAuthBusy(false);
    }
  }, [syncPasswordProviderFlag]);

  const fullSignOutGoogle = useCallback(
    async (panelToken?: string | null) => {
      authEpochRef.current += 1;
      setAuthBusy(true);
      setAuthError(null);

      const currentConsoleToken = adminConsoleTokenRef.current;
      updateConsoleToken(null);
      updatePasswordSet(false);
      syncPasswordProviderFlag(null);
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
        syncPasswordProviderFlag(null);
        setUser(null);
        setIsAdmin(false);
        setAdminChecking(false);
        setAdminConsoleStatusLoading(false);
        setAuthBusy(false);
      }
    },
    [syncPasswordProviderFlag, updateConsoleToken, updatePasswordSet],
  );

  // If Firebase Email/Password is linked, perform full Firebase sign-out (next login uses
  // password-only Firebase signInWithEmailAndPassword on any browser).
  // Otherwise, if Admin Login Password is set in Admin Panel, lock the server console session
  // so the next login on this browser uses ONLY the Admin Password without Google popups.
  const signOutUser = useCallback(
    async (panelToken?: string | null) => {
      if (
        !hasPasswordProviderRef.current &&
        adminConsolePasswordSetRef.current &&
        auth.currentUser
      ) {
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
        hasPasswordProvider,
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
        signInWithAdminPassword,
        saveAdminConsolePassword,
        sendAdminPasswordReset,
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
