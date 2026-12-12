import { auth } from './firebase';

export interface AdminPanelLockStatus {
  unlocked: boolean;
  expiresAt: number | null;
  needsSetup: boolean;
  envManaged: boolean;
}

export interface AdminPanelUnlockResult {
  unlocked: boolean;
  panelToken: string;
  expiresAt: number;
  envManaged: boolean;
}

async function getFirebaseIdToken(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in as Admin first.');
  }
  return currentUser.getIdToken();
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    const err = new Error(
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (${res.status}).`,
    ) as Error & { code?: string };
    if (typeof data.code === 'string') {
      err.code = data.code;
    }
    throw err;
  }
  return data;
}

export async function fetchAdminPanelLockStatus(
  panelToken: string | null,
): Promise<AdminPanelLockStatus> {
  const idToken = await getFirebaseIdToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${idToken}`,
  };
  if (panelToken) {
    headers['X-Admin-Panel-Token'] = panelToken;
  }
  const res = await fetch('/api/admin-panel-lock/status', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  return parseJsonResponse<AdminPanelLockStatus>(res);
}

export async function setupAdminPanelPassword(
  password: string,
  confirmPassword: string,
): Promise<AdminPanelUnlockResult> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/admin-panel-lock/setup', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password, confirmPassword }),
    cache: 'no-store',
  });
  return parseJsonResponse<AdminPanelUnlockResult>(res);
}

export async function unlockAdminPanelWithPassword(
  password: string,
): Promise<AdminPanelUnlockResult> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/admin-panel-lock/unlock', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password }),
    cache: 'no-store',
  });
  return parseJsonResponse<AdminPanelUnlockResult>(res);
}

export async function changeAdminPanelPassword(params: {
  panelToken: string;
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): Promise<void> {
  const idToken = await getFirebaseIdToken();
  const res = await fetch('/api/admin-panel-lock/change-password', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Admin-Panel-Token': params.panelToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      currentPassword: params.currentPassword,
      newPassword: params.newPassword,
      confirmNewPassword: params.confirmNewPassword,
    }),
    cache: 'no-store',
  });
  await parseJsonResponse<{ updated: boolean }>(res);
}

export async function lockAdminPanelSession(panelToken: string | null): Promise<void> {
  try {
    const idToken = await getFirebaseIdToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    };
    if (panelToken) {
      headers['X-Admin-Panel-Token'] = panelToken;
    }
    await fetch('/api/admin-panel-lock/lock', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
      cache: 'no-store',
    });
  } catch {
    // Clearing in-memory token locks the Admin Panel immediately
  }
}
