import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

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

interface StoredLockDoc {
  salt?: unknown;
  hash?: unknown;
}

interface ActivePanelSession {
  token: string;
  uid: string;
  expiresAt: number;
}

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const ADMIN_PANEL_LOCK_COLLECTION = 'admin_panel_lock';
const ADMIN_PANEL_LOCK_DOC_ID = 'panel';
const PBKDF2_ITERATIONS = 100_000;
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_FAILED_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

// Strictly in-memory session & rate-limit state (never persisted to localStorage/sessionStorage)
let activePanelSession: ActivePanelSession | null = null;
const failedAttemptsByUid = new Map<string, AttemptRecord>();

function requireSignedInAdminUid(): string {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in as Admin first.');
  }
  return currentUser.uid;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function generateRandomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2HashHex(password: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const saltBytes = hexToBytes(saltHex);
  const saltBuffer = new ArrayBuffer(saltBytes.byteLength);
  new Uint8Array(saltBuffer).set(saltBytes);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

function isValidHexLockData(data: StoredLockDoc | undefined): data is { salt: string; hash: string } {
  return Boolean(
    data &&
      typeof data.salt === 'string' &&
      /^[a-f0-9]{16,64}$/.test(data.salt) &&
      typeof data.hash === 'string' &&
      /^[a-f0-9]{64,128}$/.test(data.hash),
  );
}

function createPanelSession(uid: string): AdminPanelUnlockResult {
  const panelToken = generateRandomHex(32);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  activePanelSession = { token: panelToken, uid, expiresAt };
  return {
    unlocked: true,
    panelToken,
    expiresAt,
    envManaged: false,
  };
}

function isSessionValid(uid: string, panelToken: string | null): boolean {
  if (!panelToken || !activePanelSession) return false;
  if (activePanelSession.expiresAt <= Date.now()) {
    activePanelSession = null;
    return false;
  }
  return (
    activePanelSession.uid === uid &&
    constantTimeHexEqual(activePanelSession.token, panelToken)
  );
}

function checkRateLimit(uid: string): void {
  const record = failedAttemptsByUid.get(uid);
  if (!record) return;
  if (Date.now() >= record.resetAt) {
    failedAttemptsByUid.delete(uid);
    return;
  }
  if (record.count >= MAX_FAILED_ATTEMPTS) {
    const minutesLeft = Math.max(1, Math.ceil((record.resetAt - Date.now()) / 60_000));
    throw new Error(
      `Too many incorrect attempts. Please wait ${minutesLeft} minute${minutesLeft === 1 ? '' : 's'} and try again.`,
    );
  }
}

function recordFailedAttempt(uid: string): void {
  const now = Date.now();
  const existing = failedAttemptsByUid.get(uid);
  if (!existing || now >= existing.resetAt) {
    failedAttemptsByUid.set(uid, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export async function fetchAdminPanelLockStatus(
  panelToken: string | null,
): Promise<AdminPanelLockStatus> {
  const uid = requireSignedInAdminUid();
  const snap = await getDoc(doc(db, ADMIN_PANEL_LOCK_COLLECTION, ADMIN_PANEL_LOCK_DOC_ID));
  const data = snap.exists() ? (snap.data() as StoredLockDoc) : undefined;

  if (!isValidHexLockData(data)) {
    activePanelSession = null;
    return {
      unlocked: false,
      expiresAt: null,
      needsSetup: true,
      envManaged: false,
    };
  }

  const unlocked = isSessionValid(uid, panelToken);
  return {
    unlocked,
    expiresAt: unlocked && activePanelSession ? activePanelSession.expiresAt : null,
    needsSetup: false,
    envManaged: false,
  };
}

export async function setupAdminPanelPassword(
  password: string,
  confirmPassword: string,
): Promise<AdminPanelUnlockResult> {
  const uid = requireSignedInAdminUid();
  if (password.length < 6 || password.length > 128) {
    throw new Error('Admin Panel password must be between 6 and 128 characters.');
  }
  if (password !== confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }

  const lockRef = doc(db, ADMIN_PANEL_LOCK_COLLECTION, ADMIN_PANEL_LOCK_DOC_ID);
  const existingSnap = await getDoc(lockRef);
  if (existingSnap.exists() && isValidHexLockData(existingSnap.data() as StoredLockDoc)) {
    throw new Error('Admin Panel password is already configured. Please enter it to unlock.');
  }

  const salt = generateRandomHex(16);
  const hash = await derivePbkdf2HashHex(password, salt);

  await setDoc(lockRef, {
    salt,
    hash,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  });

  failedAttemptsByUid.delete(uid);
  return createPanelSession(uid);
}

export async function unlockAdminPanelWithPassword(
  password: string,
): Promise<AdminPanelUnlockResult> {
  const uid = requireSignedInAdminUid();
  if (!password) {
    throw new Error('Please enter the Admin Panel password.');
  }

  checkRateLimit(uid);

  const snap = await getDoc(doc(db, ADMIN_PANEL_LOCK_COLLECTION, ADMIN_PANEL_LOCK_DOC_ID));
  const data = snap.exists() ? (snap.data() as StoredLockDoc) : undefined;

  if (!isValidHexLockData(data)) {
    const err = new Error('Admin Panel password is not set yet. Please complete first-time setup.') as Error & {
      code?: string;
    };
    err.code = 'NEEDS_SETUP';
    throw err;
  }

  const computedHash = await derivePbkdf2HashHex(password, data.salt);
  if (!constantTimeHexEqual(computedHash, data.hash)) {
    recordFailedAttempt(uid);
    throw new Error('Incorrect Admin Panel password.');
  }

  failedAttemptsByUid.delete(uid);
  return createPanelSession(uid);
}

export async function changeAdminPanelPassword(params: {
  panelToken: string;
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): Promise<void> {
  const uid = requireSignedInAdminUid();
  if (!isSessionValid(uid, params.panelToken)) {
    throw new Error('Admin Panel session expired. Please unlock Admin Panel again.');
  }
  if (params.newPassword.length < 6 || params.newPassword.length > 128) {
    throw new Error('New Admin Panel password must be between 6 and 128 characters.');
  }
  if (params.newPassword !== params.confirmNewPassword) {
    throw new Error('New Password and Confirm Password do not match.');
  }

  const lockRef = doc(db, ADMIN_PANEL_LOCK_COLLECTION, ADMIN_PANEL_LOCK_DOC_ID);
  const snap = await getDoc(lockRef);
  const data = snap.exists() ? (snap.data() as StoredLockDoc) : undefined;
  if (!isValidHexLockData(data)) {
    throw new Error('Admin Panel password is not configured yet.');
  }

  const currentHash = await derivePbkdf2HashHex(params.currentPassword, data.salt);
  if (!constantTimeHexEqual(currentHash, data.hash)) {
    throw new Error('Current Admin Panel password is incorrect.');
  }

  const nextSalt = generateRandomHex(16);
  const nextHash = await derivePbkdf2HashHex(params.newPassword, nextSalt);

  await updateDoc(lockRef, {
    salt: nextSalt,
    hash: nextHash,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  });
}

export async function lockAdminPanelSession(panelToken: string | null): Promise<void> {
  if (!panelToken || !activePanelSession) {
    activePanelSession = null;
    return;
  }
  if (constantTimeHexEqual(activePanelSession.token, panelToken)) {
    activePanelSession = null;
  }
}
