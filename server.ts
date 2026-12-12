import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const BOOTSTRAPPED_ADMIN_EMAIL = 'altafmallick1985@gmail.com';
const FAILED_ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const PANEL_UNLOCK_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CONSOLE_UNLOCK_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const SESSION_SECRET =
  process.env.ADMIN_PANEL_SESSION_SECRET && process.env.ADMIN_PANEL_SESSION_SECRET.trim().length >= 16
    ? process.env.ADMIN_PANEL_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface FirebaseAppletConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
  if (!parsed.apiKey || !parsed.projectId || !parsed.firestoreDatabaseId) {
    throw new Error('firebase-applet-config.json is missing required Firebase fields.');
  }
  return {
    apiKey: parsed.apiKey,
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId,
  };
}

const firebaseConfig = loadFirebaseConfig();

interface VerifiedAdminCaller {
  uid: string;
  email: string;
  idToken: string;
}

interface StoredLockHash {
  salt: string;
  hash: string;
}

interface ActiveUnlockSession {
  jti: string;
  uid: string;
  expiresAt: number;
}

const failedAttemptsByUid = new Map<string, number[]>();
const activeUnlockSessions = new Map<string, ActiveUnlockSession>();
const failedConsoleAttemptsByUid = new Map<string, number[]>();
const activeConsoleSessions = new Map<string, ActiveUnlockSession>();

function pruneExpiredState(): void {
  const now = Date.now();
  for (const [jti, sess] of activeUnlockSessions.entries()) {
    if (sess.expiresAt <= now) {
      activeUnlockSessions.delete(jti);
    }
  }
  for (const [jti, sess] of activeConsoleSessions.entries()) {
    if (sess.expiresAt <= now) {
      activeConsoleSessions.delete(jti);
    }
  }
  for (const [uid, timestamps] of failedAttemptsByUid.entries()) {
    const recent = timestamps.filter((ts) => now - ts < FAILED_ATTEMPT_WINDOW_MS);
    if (recent.length === 0) {
      failedAttemptsByUid.delete(uid);
    } else {
      failedAttemptsByUid.set(uid, recent);
    }
  }
  for (const [uid, timestamps] of failedConsoleAttemptsByUid.entries()) {
    const recent = timestamps.filter((ts) => now - ts < FAILED_ATTEMPT_WINDOW_MS);
    if (recent.length === 0) {
      failedConsoleAttemptsByUid.delete(uid);
    } else {
      failedConsoleAttemptsByUid.set(uid, recent);
    }
  }
}

setInterval(pruneExpiredState, 60 * 1000).unref();

function getEnvAdminPanelPassword(): string | null {
  const raw = process.env.ADMIN_PANEL_PASSWORD?.trim() ?? '';
  return raw.length > 0 ? raw : null;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 32).toString('hex');
}

function verifyPasswordAgainstScrypt(password: string, stored: StoredLockHash): boolean {
  const candidate = crypto.scryptSync(password, stored.salt, 32);
  const expected = Buffer.from(stored.hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function verifyPasswordAgainstEnv(password: string, envPassword: string): boolean {
  const a = crypto.createHash('sha256').update(password, 'utf-8').digest();
  const b = crypto.createHash('sha256').update(envPassword, 'utf-8').digest();
  return crypto.timingSafeEqual(a, b);
}

function getFirestoreLockDocPath(docId: 'default' | 'login' = 'default'): string {
  return `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admin_panel_lock/${docId}`;
}

function getFirestoreLockDocUrl(docId: 'default' | 'login' = 'default'): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/admin_panel_lock/${encodeURIComponent(docId)}`;
}

function getFirestoreCommitUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents:commit`;
}

async function readStoredLockHash(
  idToken: string,
  docId: 'default' | 'login' = 'default',
): Promise<StoredLockHash | null> {
  const res = await fetch(getFirestoreLockDocUrl(docId), {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Could not read Admin lock state (${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as {
    fields?: {
      salt?: { stringValue?: string };
      hash?: { stringValue?: string };
    };
  };
  const salt = data.fields?.salt?.stringValue ?? '';
  const hash = data.fields?.hash?.stringValue ?? '';
  if (!/^[a-f0-9]{16,64}$/.test(salt) || !/^[a-f0-9]{64,128}$/.test(hash)) {
    return null;
  }
  return { salt, hash };
}

async function writeStoredLockHash(params: {
  idToken: string;
  uid: string;
  salt: string;
  hash: string;
  mustNotExist: boolean;
  docId?: 'default' | 'login';
}): Promise<{ conflict: boolean }> {
  const targetDocId = params.docId ?? 'default';
  const res = await fetch(getFirestoreCommitUrl(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: getFirestoreLockDocPath(targetDocId),
            fields: {
              salt: { stringValue: params.salt },
              hash: { stringValue: params.hash },
              updatedByUid: { stringValue: params.uid },
            },
          },
          updateTransforms: [
            {
              fieldPath: 'updatedAt',
              setToServerValue: 'REQUEST_TIME',
            },
          ],
          currentDocument: params.mustNotExist ? { exists: false } : { exists: true },
        },
      ],
    }),
  });

  if (res.status === 409 || res.status === 412) {
    return { conflict: true };
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Could not save Admin password (${res.status}): ${errText.slice(0, 160)}`);
  }
  return { conflict: false };
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  return match ? match[1] : null;
}

function getPanelTokenHeader(req: Request): string | null {
  const raw = req.headers['x-admin-panel-token'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 512 ? trimmed : null;
}

function getConsoleTokenHeader(req: Request): string | null {
  const raw = req.headers['x-admin-console-token'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 512 ? trimmed : null;
}

async function verifyFirebaseAdminCaller(req: Request): Promise<VerifiedAdminCaller | null> {
  const idToken = getBearerToken(req);
  if (!idToken) return null;

  try {
    const lookupUrl = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const lookupRes = await fetch(lookupUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!lookupRes.ok) return null;

    const lookupJson = (await lookupRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };

    const user = lookupJson.users?.[0];
    if (!user || !user.localId || !user.email || !user.emailVerified || user.disabled) {
      return null;
    }

    const normalizedEmail = user.email.toLowerCase();
    if (normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
      return { uid: user.localId, email: normalizedEmail, idToken };
    }

    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(user.localId)}`;
    const adminDocRes = await fetch(adminDocUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!adminDocRes.ok) return null;

    const adminDocJson = (await adminDocRes.json()) as {
      fields?: { role?: { stringValue?: string } };
    };
    if (adminDocJson.fields?.role?.stringValue !== 'admin') {
      return null;
    }

    return { uid: user.localId, email: normalizedEmail, idToken };
  } catch {
    return null;
  }
}

function signUnlockToken(payload: { jti: string; uid: string; exp: number }): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(
  token: string | null,
  expectedUid: string,
  store: Map<string, ActiveUnlockSession>,
): ActiveUnlockSession | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [body, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as {
      jti?: string;
      uid?: string;
      exp?: number;
    };
    if (!parsed.jti || !parsed.uid || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.uid !== expectedUid || parsed.exp <= Date.now()) {
      return null;
    }
    const active = store.get(parsed.jti);
    if (!active || active.uid !== expectedUid || active.expiresAt <= Date.now()) {
      return null;
    }
    return active;
  } catch {
    return null;
  }
}

function verifyUnlockToken(token: string | null, expectedUid: string): ActiveUnlockSession | null {
  return verifySessionToken(token, expectedUid, activeUnlockSessions);
}

function verifyConsoleToken(token: string | null, expectedUid: string): ActiveUnlockSession | null {
  return verifySessionToken(token, expectedUid, activeConsoleSessions);
}

function issueUnlockSession(uid: string): { panelToken: string; expiresAt: number } {
  const jti = crypto.randomBytes(20).toString('hex');
  const expiresAt = Date.now() + PANEL_UNLOCK_TTL_MS;
  activeUnlockSessions.set(jti, { jti, uid, expiresAt });
  const panelToken = signUnlockToken({ jti, uid, exp: expiresAt });
  return { panelToken, expiresAt };
}

function issueConsoleSession(uid: string): { consoleToken: string; expiresAt: number } {
  const jti = crypto.randomBytes(20).toString('hex');
  const expiresAt = Date.now() + CONSOLE_UNLOCK_TTL_MS;
  activeConsoleSessions.set(jti, { jti, uid, expiresAt });
  const consoleToken = signUnlockToken({ jti, uid, exp: expiresAt });
  return { consoleToken, expiresAt };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.use('/api/admin-panel-lock', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/admin-panel-lock/status', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin sign-in required.' });
      return;
    }

    pruneExpiredState();
    const session = verifyUnlockToken(getPanelTokenHeader(req), caller.uid);
    const envPassword = getEnvAdminPanelPassword();

    if (envPassword) {
      res.json({
        unlocked: Boolean(session),
        expiresAt: session ? session.expiresAt : null,
        needsSetup: false,
        envManaged: true,
      });
      return;
    }

    try {
      const stored = await readStoredLockHash(caller.idToken);
      res.json({
        unlocked: Boolean(session),
        expiresAt: session ? session.expiresAt : null,
        needsSetup: stored === null,
        envManaged: false,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to check lock status.';
      console.error('Admin Panel lock status error:', msg);
      res.status(500).json({ error: 'Could not check Admin Panel lock status. Please try again.' });
    }
  });

  app.post('/api/admin-panel-lock/setup', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin sign-in required.' });
      return;
    }

    if (getEnvAdminPanelPassword()) {
      res.status(409).json({
        error: 'Admin Panel password is already configured via server Secrets.',
      });
      return;
    }

    const body = req.body as { password?: unknown; confirmPassword?: unknown } | undefined;
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Admin Panel password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and Confirm Password do not match.' });
      return;
    }

    try {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(password, salt);
      const { conflict } = await writeStoredLockHash({
        idToken: caller.idToken,
        uid: caller.uid,
        salt,
        hash,
        mustNotExist: true,
      });

      if (conflict) {
        res.status(409).json({
          error: 'Admin Panel password is already set. Please enter your password to unlock.',
        });
        return;
      }

      const { panelToken, expiresAt } = issueUnlockSession(caller.uid);
      res.json({
        unlocked: true,
        panelToken,
        expiresAt,
        envManaged: false,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to save password.';
      console.error('Admin Panel setup error:', msg);
      res.status(500).json({ error: 'Could not save Admin Panel password. Please try again.' });
    }
  });

  app.post('/api/admin-panel-lock/unlock', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin sign-in required.' });
      return;
    }

    pruneExpiredState();

    const now = Date.now();
    const recentFailures = (failedAttemptsByUid.get(caller.uid) ?? []).filter(
      (ts) => now - ts < FAILED_ATTEMPT_WINDOW_MS,
    );
    if (recentFailures.length >= MAX_FAILED_ATTEMPTS) {
      res.status(429).json({
        error: 'Too many incorrect password attempts. Please wait 15 minutes and try again.',
      });
      return;
    }

    const body = req.body as { password?: unknown } | undefined;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Please enter the Admin Panel password.' });
      return;
    }

    const envPassword = getEnvAdminPanelPassword();
    let isValid = false;

    if (envPassword) {
      isValid = verifyPasswordAgainstEnv(password, envPassword);
    } else {
      try {
        const stored = await readStoredLockHash(caller.idToken);
        if (!stored) {
          res.status(409).json({
            code: 'NEEDS_SETUP',
            error: 'Admin Panel password has not been set yet. Set your password below.',
          });
          return;
        }
        isValid = verifyPasswordAgainstScrypt(password, stored);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Verification failed.';
        console.error('Admin Panel unlock error:', msg);
        res.status(500).json({ error: 'Could not verify Admin Panel password. Please try again.' });
        return;
      }
    }

    if (!isValid) {
      recentFailures.push(now);
      failedAttemptsByUid.set(caller.uid, recentFailures);
      const remaining = MAX_FAILED_ATTEMPTS - recentFailures.length;
      res.status(401).json({
        error:
          remaining > 0
            ? `Incorrect Admin Panel password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many incorrect password attempts. Please wait 15 minutes and try again.',
      });
      return;
    }

    failedAttemptsByUid.delete(caller.uid);
    const { panelToken, expiresAt } = issueUnlockSession(caller.uid);
    res.json({
      unlocked: true,
      panelToken,
      expiresAt,
      envManaged: Boolean(envPassword),
    });
  });

  app.post('/api/admin-panel-lock/change-password', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin sign-in required.' });
      return;
    }

    const session = verifyUnlockToken(getPanelTokenHeader(req), caller.uid);
    if (!session) {
      res.status(401).json({ error: 'Unlock the Admin Panel first before changing its password.' });
      return;
    }

    if (getEnvAdminPanelPassword()) {
      res.status(409).json({
        error: 'Admin Panel password is controlled by ADMIN_PANEL_PASSWORD in Settings -> Secrets.',
      });
      return;
    }

    const body = req.body as
      | { currentPassword?: unknown; newPassword?: unknown; confirmNewPassword?: unknown }
      | undefined;
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const confirmNewPassword =
      typeof body?.confirmNewPassword === 'string' ? body.confirmNewPassword : '';

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      res.status(400).json({ error: 'New Password and Confirm Password do not match.' });
      return;
    }

    try {
      const stored = await readStoredLockHash(caller.idToken);
      if (!stored || !verifyPasswordAgainstScrypt(currentPassword, stored)) {
        res.status(401).json({ error: 'Current Admin Panel password is incorrect.' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(newPassword, salt);
      await writeStoredLockHash({
        idToken: caller.idToken,
        uid: caller.uid,
        salt,
        hash,
        mustNotExist: false,
      });

      res.json({ updated: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not update password.';
      console.error('Admin Panel change password error:', msg);
      res.status(500).json({ error: 'Could not update Admin Panel password. Please try again.' });
    }
  });

  app.post('/api/admin-panel-lock/lock', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin sign-in required.' });
      return;
    }

    const session = verifyUnlockToken(getPanelTokenHeader(req), caller.uid);
    if (session) {
      activeUnlockSessions.delete(session.jti);
    }

    res.json({ unlocked: false });
  });

  // ---------------------------------------------------------------------------
  // Admin Console Password-Only Sign-In (/api/admin-console-auth/*)
  // Once Admin sets the Admin Login Password inside Admin Panel, signing out
  // locks the Admin Console so subsequent logins require ONLY this password.
  // ---------------------------------------------------------------------------
  app.use('/api/admin-console-auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  function getVerifiedFirebaseSignInProvider(idToken: string): string {
    try {
      const parts = idToken.split('.');
      if (parts.length !== 3) return '';
      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf-8'),
      ) as { firebase?: { sign_in_provider?: string } };
      return String(payload.firebase?.sign_in_provider ?? '');
    } catch {
      return '';
    }
  }

  app.get('/api/admin-console-auth/status', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin verification required.' });
      return;
    }

    pruneExpiredState();
    const existingSession = verifyConsoleToken(getConsoleTokenHeader(req), caller.uid);
    const signInProvider = getVerifiedFirebaseSignInProvider(caller.idToken);

    try {
      const stored = await readStoredLockHash(caller.idToken, 'login');
      // If caller authenticated directly via Firebase Email/Password, auto-issue a session token
      if (!existingSession && signInProvider === 'password') {
        const issued = issueConsoleSession(caller.uid);
        res.json({
          passwordSet: true,
          unlocked: true,
          consoleToken: issued.consoleToken,
          expiresAt: issued.expiresAt,
        });
        return;
      }

      res.json({
        passwordSet: stored !== null,
        unlocked: Boolean(existingSession),
        expiresAt: existingSession ? existingSession.expiresAt : null,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to check Admin Login status.';
      console.error('Admin console auth status error:', msg);
      res.status(500).json({ error: 'Could not check Admin Login status. Please try again.' });
    }
  });

  app.post('/api/admin-console-auth/set-password', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin verification required.' });
      return;
    }

    const body = req.body as { password?: unknown; confirmPassword?: unknown } | undefined;
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Admin Login Password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Admin Password and Confirm Password do not match.' });
      return;
    }

    try {
      const existing = await readStoredLockHash(caller.idToken, 'login');
      if (existing) {
        const hasConsoleSession = Boolean(
          verifyConsoleToken(getConsoleTokenHeader(req), caller.uid),
        );
        const hasPanelSession = Boolean(verifyUnlockToken(getPanelTokenHeader(req), caller.uid));
        if (!hasConsoleSession && !hasPanelSession) {
          res.status(401).json({
            error: 'Sign in with your current Admin Password before changing it.',
          });
          return;
        }
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(password, salt);
      await writeStoredLockHash({
        idToken: caller.idToken,
        uid: caller.uid,
        salt,
        hash,
        mustNotExist: existing === null,
        docId: 'login',
      });

      const { consoleToken, expiresAt } = issueConsoleSession(caller.uid);
      res.json({
        passwordSet: true,
        unlocked: true,
        consoleToken,
        expiresAt,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not save Admin Login Password.';
      console.error('Admin console set-password error:', msg);
      res.status(500).json({ error: 'Could not save Admin Login Password. Please try again.' });
    }
  });

  app.post('/api/admin-console-auth/unlock', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'One-time device verification required first.' });
      return;
    }

    pruneExpiredState();
    const now = Date.now();
    const recentFailures = (failedConsoleAttemptsByUid.get(caller.uid) ?? []).filter(
      (ts) => now - ts < FAILED_ATTEMPT_WINDOW_MS,
    );
    if (recentFailures.length >= MAX_FAILED_ATTEMPTS) {
      res.status(429).json({
        error: 'Too many incorrect password attempts. Please wait 15 minutes and try again.',
      });
      return;
    }

    const body = req.body as { password?: unknown } | undefined;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Please enter the Admin Password.' });
      return;
    }

    try {
      const stored = await readStoredLockHash(caller.idToken, 'login');
      if (!stored) {
        const { consoleToken, expiresAt } = issueConsoleSession(caller.uid);
        res.json({
          passwordSet: false,
          unlocked: true,
          consoleToken,
          expiresAt,
        });
        return;
      }

      const isValid = verifyPasswordAgainstScrypt(password, stored);
      if (!isValid) {
        recentFailures.push(now);
        failedConsoleAttemptsByUid.set(caller.uid, recentFailures);
        const remaining = MAX_FAILED_ATTEMPTS - recentFailures.length;
        res.status(401).json({
          error:
            remaining > 0
              ? `Incorrect Admin Password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
              : 'Too many incorrect password attempts. Please wait 15 minutes and try again.',
        });
        return;
      }

      failedConsoleAttemptsByUid.delete(caller.uid);
      const { consoleToken, expiresAt } = issueConsoleSession(caller.uid);
      res.json({
        passwordSet: true,
        unlocked: true,
        consoleToken,
        expiresAt,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Verification failed.';
      console.error('Admin console unlock error:', msg);
      res.status(500).json({ error: 'Could not verify Admin Password. Please try again.' });
    }
  });

  app.post('/api/admin-console-auth/logout', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseAdminCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authorized admin verification required.' });
      return;
    }

    const consoleSession = verifyConsoleToken(getConsoleTokenHeader(req), caller.uid);
    if (consoleSession) {
      activeConsoleSessions.delete(consoleSession.jti);
    }
    const panelSession = verifyUnlockToken(getPanelTokenHeader(req), caller.uid);
    if (panelSession) {
      activeUnlockSessions.delete(panelSession.jti);
    }

    res.json({ unlocked: false });
  });

  app.post(
    '/api/admin-console-auth/session-from-password-login',
    async (req: Request, res: Response) => {
      const caller = await verifyFirebaseAdminCaller(req);
      if (!caller) {
        res.status(401).json({ error: 'Authorized admin sign-in required.' });
        return;
      }

      const signInProvider = getVerifiedFirebaseSignInProvider(caller.idToken);
      if (signInProvider !== 'password') {
        res.status(403).json({
          error: 'Password sign-in required to unlock the Admin Console.',
        });
        return;
      }

      const { consoleToken, expiresAt } = issueConsoleSession(caller.uid);
      res.json({
        passwordSet: true,
        unlocked: true,
        consoleToken,
        expiresAt,
      });
    },
  );

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BHANGAMORA GP SPORTS server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
