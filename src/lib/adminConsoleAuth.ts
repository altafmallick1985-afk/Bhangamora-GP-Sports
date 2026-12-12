import { auth } from './firebase';

export interface AdminConsoleAuthStatus {
  passwordSet: boolean;
  unlocked: boolean;
  consoleToken?: string;
  expiresAt: number | null;
}

export interface AdminConsoleUnlockResult {
  passwordSet: boolean;
  unlocked: boolean;
  consoleToken: string;
  expiresAt: number;
}

async function getFirebaseIdToken(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Device verification required first.');
  }
  return currentUser.getIdToken();
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (${res.status}).`,
    );
  }
  return data;
}

export async function fetchAdminConsoleAuthStatus(
  consoleToken: string | null,
): Promise<AdminConsoleAuthStatus> {
  const idToken = await getFirebaseIdToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${idToken}`,
  };
  if (consoleToken) {
    headers['X-Admin-Console-Token'] = consoleToken;
  }
  const res = await fetch('/api/admin-console-auth/status', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  return parseJsonResponse<AdminConsoleAuthStatus>(res);
}

export async function saveAdminConsolePasswordApi(params: {
  password: string;
  confirmPassword: string;
  consoleToken: string | null;
  panelToken: string | null;
}): Promise<AdminConsoleUnlockResult> {
  const idToken = await getFirebaseIdToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json',
  };
  if (params.consoleToken) {
    headers['X-Admin-Console-Token'] = params.consoleToken;
  }
  if (params.panelToken) {
    headers['X-Admin-Panel-Token'] = params.panelToken;
  }
  const res = await fetch('/api/admin-console-auth/set-password', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      password: params.password,
      confirmPassword: params.confirmPassword,
    }),
    cache: 'no-store',
  });
  return parseJsonResponse<AdminConsoleUnlockResult>(res);
}

export async function unlockAdminConsoleWithPasswordApi(
  password: string,
): Promise<AdminConsoleUnlockResult> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/admin-console-auth/unlock', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password }),
    cache: 'no-store',
  });
  return parseJsonResponse<AdminConsoleUnlockResult>(res);
}

export async function logoutAdminConsoleSessionApi(
  consoleToken: string | null,
  panelToken: string | null,
): Promise<void> {
  try {
    const idToken = await getFirebaseIdToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    };
    if (consoleToken) {
      headers['X-Admin-Console-Token'] = consoleToken;
    }
    if (panelToken) {
      headers['X-Admin-Panel-Token'] = panelToken;
    }
    await fetch('/api/admin-console-auth/logout', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
      cache: 'no-store',
    });
  } catch {
    // Clearing in-memory tokens locks the session immediately
  }
}

export async function issueConsoleSessionFromPasswordLoginApi(): Promise<AdminConsoleUnlockResult> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/admin-console-auth/session-from-password-login', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
    cache: 'no-store',
  });
  return parseJsonResponse<AdminConsoleUnlockResult>(res);
}
