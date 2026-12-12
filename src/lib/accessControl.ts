import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { GP_SCHOOLS, type SchoolInfo } from '../data/schools';
import { formatDobDisplay } from './dateFormat';
import { db, handleFirestoreError, OperationType } from './firebase';

import type { AgeGroup, EventId, Gender } from '../types/sports';

export interface SchoolAccessRecord {
  udiseCode: string;
  schoolName: string;
  enabled: boolean;
  passwordSet: boolean;
  entryLocked: boolean;
}

export interface SchoolEntryReceiptEntry {
  slotDocId: string;
  chestNo?: number;
  participantName: string;
  fatherName: string;
  dob: string;
  studentClass: string;
  gender: Gender;
  group: AgeGroup;
  event: EventId;
}

export interface SchoolEntryReceiptRecord {
  udiseCode: string;
  schoolName: string;
  submissionId: string;
  submittedByUid: string;
  participantCount: number;
  entries: SchoolEntryReceiptEntry[];
}

export interface SchoolPortalState {
  enabled: boolean;
  entryLocked: boolean;
  receipt: SchoolEntryReceiptRecord | null;
}

export interface AdminAccessSummary {
  credentialsEnabled: boolean;
  loginId: string;
}

const PBKDF2_ITERATIONS = 100_000;
const SCHOOL_SALT_PREFIX = 'bhangamora-gp-sports-school-auth-v1:';
const ADMIN_SALT_PREFIX = 'bhangamora-gp-sports-admin-auth-v1:';

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function derivePbkdf2Hex(secret: string, saltString: string, byteLength = 24): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: encoder.encode(saltString),
    },
    keyMaterial,
    byteLength * 8,
  );
  return toHex(derivedBits);
}

export async function deriveSchoolAuthTokenId(udiseCode: string, password: string): Promise<string> {
  const cleanUdise = udiseCode.trim();
  const hex = await derivePbkdf2Hex(password, `${SCHOOL_SALT_PREFIX}${cleanUdise}`, 20);
  return `sch_${cleanUdise}_${hex}`;
}

export async function deriveAdminAuthTokenId(loginId: string, password: string): Promise<string> {
  const normalizedId = loginId.trim().toLowerCase();
  const hex = await derivePbkdf2Hex(password, `${ADMIN_SALT_PREFIX}${normalizedId}`, 24);
  return `adm_${hex}`;
}

export async function verifySchoolLogin(
  udiseCode: string,
  password: string,
): Promise<{ ok: true; school: SchoolInfo; tokenId: string } | { ok: false; error: string }> {
  const school = GP_SCHOOLS.find((s) => s.udiseCode === udiseCode.trim());
  if (!school) {
    return { ok: false, error: 'Please select a valid Primary School.' };
  }
  if (!password || password.trim().length === 0) {
    return { ok: false, error: 'Please enter the school password.' };
  }

  try {
    const accessSnap = await getDoc(doc(db, 'school_access', school.udiseCode));
    if (!accessSnap.exists()) {
      return {
        ok: false,
        error: `No password has been set for ${school.name} yet. Please contact the Admin.`,
      };
    }
    const accessData = accessSnap.data();
    if (accessData.enabled === false) {
      return {
        ok: false,
        error: `Entry login for ${school.name} is currently disabled by the Admin.`,
      };
    }
    if (accessData.passwordSet !== true) {
      return {
        ok: false,
        error: `No password has been set for ${school.name} yet. Please contact the Admin.`,
      };
    }

    const tokenId = await deriveSchoolAuthTokenId(school.udiseCode, password);
    const tokenSnap = await getDoc(doc(db, 'school_auth_tokens', tokenId));
    if (!tokenSnap.exists()) {
      return {
        ok: false,
        error: 'Incorrect password for the selected school. Please check with the Admin.',
      };
    }
    const tokenData = tokenSnap.data();
    if (tokenData.udiseCode !== school.udiseCode || tokenData.enabled !== true) {
      return {
        ok: false,
        error: `Entry login for ${school.name} is currently disabled by the Admin.`,
      };
    }

    return { ok: true, school, tokenId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to verify school login right now.';
    return { ok: false, error: msg };
  }
}

export async function loadSchoolPortalState(
  udiseCode: string,
  tokenId: string,
): Promise<SchoolPortalState> {
  const cleanUdise = udiseCode.trim();
  const cleanToken = tokenId.trim();
  try {
    const [accessSnap, receiptSnap] = await Promise.all([
      getDoc(doc(db, 'school_access', cleanUdise)),
      cleanToken ? getDoc(doc(db, 'school_entry_receipts', cleanToken)) : Promise.resolve(null),
    ]);

    const accessData = accessSnap.exists() ? accessSnap.data() : null;
    const enabled = accessData ? accessData.enabled !== false : true;
    const entryLocked = accessData ? accessData.entryLocked === true : false;

    let receipt: SchoolEntryReceiptRecord | null = null;
    if (receiptSnap && receiptSnap.exists()) {
      const rData = receiptSnap.data();
      const rawEntries = Array.isArray(rData.entries) ? rData.entries : [];
      const entries: SchoolEntryReceiptEntry[] = rawEntries
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          slotDocId: String(item.slotDocId ?? ''),
          chestNo: Number(item.chestNo ?? 0),
          participantName: String(item.participantName ?? ''),
          fatherName: String(item.fatherName ?? ''),
          dob: String(item.dob ?? ''),
          studentClass: String(item.studentClass ?? ''),
          gender: (item.gender === 'girls' ? 'girls' : 'boys') as Gender,
          group: (['A', 'B', 'C', 'D', 'E'].includes(String(item.group))
            ? String(item.group)
            : 'A') as AgeGroup,
          event: String(item.event ?? '75m') as EventId,
        }));

      if (entries.length > 0) {
        receipt = {
          udiseCode: String(rData.udiseCode ?? cleanUdise),
          schoolName: String(rData.schoolName ?? ''),
          submissionId: String(rData.submissionId ?? ''),
          submittedByUid: String(rData.submittedByUid ?? cleanToken),
          participantCount: Number(rData.participantCount ?? entries.length),
          entries,
        };
      }
    }

    return { enabled, entryLocked, receipt };
  } catch {
    return { enabled: true, entryLocked: false, receipt: null };
  }
}

export async function loadAllSchoolAccessForAdmin(): Promise<Record<string, SchoolAccessRecord>> {
  try {
    const snap = await getDocs(query(collection(db, 'school_access'), limit(50)));
    const map: Record<string, SchoolAccessRecord> = {};
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const udiseCode = String(data.udiseCode ?? docSnap.id);
      map[udiseCode] = {
        udiseCode,
        schoolName: String(data.schoolName ?? ''),
        enabled: data.enabled !== false,
        passwordSet: data.passwordSet === true,
        entryLocked: data.entryLocked === true,
      };
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'school_access');
  }
}

export function subscribeAllSchoolAccessForAdmin(
  onUpdate: (map: Record<string, SchoolAccessRecord>) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'school_access'), limit(50)),
    (snap) => {
      const map: Record<string, SchoolAccessRecord> = {};
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const udiseCode = String(data.udiseCode ?? docSnap.id);
        map[udiseCode] = {
          udiseCode,
          schoolName: String(data.schoolName ?? ''),
          enabled: data.enabled !== false,
          passwordSet: data.passwordSet === true,
          entryLocked: data.entryLocked === true,
        };
      }
      onUpdate(map);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

/**
 * Builds receipt entries from live `gp_participants` docs so when Admin unlocks a school,
 * the school receives the exact current Admin Console entries (including exact doc IDs & chest numbers).
 */
function buildReceiptEntriesFromDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>,
): SchoolEntryReceiptEntry[] {
  return docs
    .map((docSnap) => {
      const data = docSnap.data();
      const events = Array.isArray(data.events) ? data.events : [];
      const firstEvent = String(events[0] ?? '75m') as EventId;
      return {
        slotDocId: docSnap.id,
        chestNo: Number(data.chestNo ?? 0),
        participantName: String(data.studentName ?? ''),
        fatherName: String(data.fatherName ?? ''),
        dob: formatDobDisplay(String(data.dob ?? '')),
        studentClass: String(data.studentClass ?? ''),
        gender: (data.gender === 'girls' ? 'girls' : 'boys') as Gender,
        group: (['A', 'B', 'C', 'D', 'E'].includes(String(data.group))
          ? String(data.group)
          : 'A') as AgeGroup,
        event: firstEvent,
      };
    })
    .filter((entry) => entry.participantName.trim().length > 0)
    .sort((a, b) => {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
      if (a.gender !== b.gender) return a.gender.localeCompare(b.gender);
      return a.participantName.localeCompare(b.participantName);
    });
}

export async function saveSchoolPasswordByAdmin(params: {
  school: SchoolInfo;
  password: string;
  enabled: boolean;
  entryLocked?: boolean;
  uid: string;
}): Promise<void> {
  const { school, password, enabled, entryLocked = false, uid } = params;
  if (password.length < 4 || password.length > 64) {
    throw new Error('School password must be between 4 and 64 characters.');
  }

  const newTokenId = await deriveSchoolAuthTokenId(school.udiseCode, password);
  try {
    const [existingTokensSnap, existingReceiptsSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'school_auth_tokens'), where('udiseCode', '==', school.udiseCode), limit(20)),
      ),
      getDocs(
        query(collection(db, 'school_entry_receipts'), where('udiseCode', '==', school.udiseCode), limit(5)),
      ),
    ]);

    const batch = writeBatch(db);
    for (const docSnap of existingTokensSnap.docs) {
      if (docSnap.id !== newTokenId) {
        batch.delete(docSnap.ref);
      }
    }

    // Migrate existing school entry receipt to the new tokenId so the school can still download its PDF
    const oldReceiptDoc = existingReceiptsSnap.docs[0];
    if (oldReceiptDoc && oldReceiptDoc.id !== newTokenId) {
      const oldData = oldReceiptDoc.data();
      batch.set(doc(db, 'school_entry_receipts', newTokenId), {
        udiseCode: school.udiseCode,
        schoolName: school.name,
        submissionId: String(oldData.submissionId ?? `migrated_${Date.now()}`),
        submittedByUid: newTokenId,
        participantCount: Number(oldData.participantCount ?? 1),
        entries: Array.isArray(oldData.entries) ? oldData.entries : [],
        updatedAt: serverTimestamp(),
      });
      for (const rDoc of existingReceiptsSnap.docs) {
        if (rDoc.id !== newTokenId) {
          batch.delete(rDoc.ref);
        }
      }
    }

    batch.set(doc(db, 'school_auth_tokens', newTokenId), {
      udiseCode: school.udiseCode,
      schoolName: school.name,
      enabled,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'school_access', school.udiseCode), {
      udiseCode: school.udiseCode,
      schoolName: school.name,
      enabled,
      passwordSet: true,
      entryLocked,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `school_access/${school.udiseCode}`);
  }
}

export async function setSchoolAccessEnabledByAdmin(params: {
  school: SchoolInfo;
  enabled: boolean;
  passwordSet: boolean;
  entryLocked?: boolean;
  uid: string;
}): Promise<void> {
  const { school, enabled, passwordSet, entryLocked = false, uid } = params;
  try {
    const existingTokensSnap = await getDocs(
      query(collection(db, 'school_auth_tokens'), where('udiseCode', '==', school.udiseCode), limit(20)),
    );

    const batch = writeBatch(db);
    for (const docSnap of existingTokensSnap.docs) {
      batch.set(docSnap.ref, {
        udiseCode: school.udiseCode,
        schoolName: school.name,
        enabled,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'school_access', school.udiseCode), {
      udiseCode: school.udiseCode,
      schoolName: school.name,
      enabled,
      passwordSet: passwordSet || existingTokensSnap.size > 0,
      entryLocked,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `school_access/${school.udiseCode}`);
  }
}

export async function setSchoolEntryLockedByAdmin(params: {
  school: SchoolInfo;
  entryLocked: boolean;
  enabled: boolean;
  passwordSet: boolean;
  uid: string;
}): Promise<void> {
  const { school, entryLocked, enabled, passwordSet, uid } = params;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'school_access', school.udiseCode), {
      udiseCode: school.udiseCode,
      schoolName: school.name,
      enabled,
      passwordSet,
      entryLocked,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    // When unlocking a school for updates, sync its receipt from live gp_participants so edits/deletions match Admin Console 1:1
    if (!entryLocked) {
      const [tokensSnap, participantsSnap, existingReceiptsSnap] = await Promise.all([
        getDocs(
          query(collection(db, 'school_auth_tokens'), where('udiseCode', '==', school.udiseCode), limit(5)),
        ),
        getDocs(
          query(collection(db, 'gp_participants'), where('udiseCode', '==', school.udiseCode), limit(100)),
        ),
        getDocs(
          query(collection(db, 'school_entry_receipts'), where('udiseCode', '==', school.udiseCode), limit(5)),
        ),
      ]);

      const activeTokenId = tokensSnap.docs[0]?.id;
      if (activeTokenId) {
        const liveEntries = buildReceiptEntriesFromDocs(participantsSnap.docs).slice(0, 40);
        if (liveEntries.length > 0) {
          const existingSubId = String(existingReceiptsSnap.docs[0]?.data().submissionId ?? '');
          batch.set(doc(db, 'school_entry_receipts', activeTokenId), {
            udiseCode: school.udiseCode,
            schoolName: school.name,
            submissionId: existingSubId || `sync_${Date.now()}`,
            submittedByUid: activeTokenId,
            participantCount: liveEntries.length,
            entries: liveEntries,
            updatedAt: serverTimestamp(),
          });
        } else {
          for (const rDoc of existingReceiptsSnap.docs) {
            batch.delete(rDoc.ref);
          }
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `school_access/${school.udiseCode}`);
  }
}

export async function setAllSchoolsEntryLockedByAdmin(params: {
  entryLocked: boolean;
  existingAccess: Record<string, SchoolAccessRecord>;
  uid: string;
}): Promise<void> {
  const { entryLocked, existingAccess, uid } = params;
  try {
    const batch = writeBatch(db);
    for (const school of GP_SCHOOLS) {
      const current = existingAccess[school.udiseCode];
      batch.set(doc(db, 'school_access', school.udiseCode), {
        udiseCode: school.udiseCode,
        schoolName: school.name,
        enabled: current ? current.enabled : true,
        passwordSet: current ? current.passwordSet : false,
        entryLocked,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    if (!entryLocked) {
      const [tokensSnap, participantsSnap, receiptsSnap] = await Promise.all([
        getDocs(query(collection(db, 'school_auth_tokens'), limit(100))),
        getDocs(query(collection(db, 'gp_participants'), limit(1000))),
        getDocs(query(collection(db, 'school_entry_receipts'), limit(100))),
      ]);

      const tokenByUdise = new Map<string, string>();
      for (const tDoc of tokensSnap.docs) {
        const u = String(tDoc.data().udiseCode ?? '');
        if (u && !tokenByUdise.has(u)) tokenByUdise.set(u, tDoc.id);
      }

      const docsByUdise = new Map<string, Array<{ id: string; data: () => Record<string, unknown> }>>();
      for (const pDoc of participantsSnap.docs) {
        const u = String(pDoc.data().udiseCode ?? '');
        if (!u) continue;
        const arr = docsByUdise.get(u) ?? [];
        arr.push(pDoc);
        docsByUdise.set(u, arr);
      }

      const receiptSubByUdise = new Map<string, string>();
      for (const rDoc of receiptsSnap.docs) {
        const u = String(rDoc.data().udiseCode ?? '');
        if (u && !receiptSubByUdise.has(u)) {
          receiptSubByUdise.set(u, String(rDoc.data().submissionId ?? ''));
        }
      }

      for (const school of GP_SCHOOLS) {
        const tokenId = tokenByUdise.get(school.udiseCode);
        if (!tokenId) continue;
        const liveEntries = buildReceiptEntriesFromDocs(docsByUdise.get(school.udiseCode) ?? []).slice(0, 40);
        if (liveEntries.length > 0) {
          batch.set(doc(db, 'school_entry_receipts', tokenId), {
            udiseCode: school.udiseCode,
            schoolName: school.name,
            submissionId: receiptSubByUdise.get(school.udiseCode) || `sync_${Date.now()}`,
            submittedByUid: tokenId,
            participantCount: liveEntries.length,
            entries: liveEntries,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'school_access');
  }
}

export async function setAllSchoolsAccessEnabledByAdmin(params: {
  enabled: boolean;
  existingAccess: Record<string, SchoolAccessRecord>;
  uid: string;
}): Promise<void> {
  const { enabled, existingAccess, uid } = params;
  try {
    const tokensSnap = await getDocs(query(collection(db, 'school_auth_tokens'), limit(100)));
    const tokenUdiseSet = new Set<string>();
    const batch = writeBatch(db);

    for (const docSnap of tokensSnap.docs) {
      const data = docSnap.data();
      const udiseCode = String(data.udiseCode ?? '');
      const schoolName = String(data.schoolName ?? '');
      if (udiseCode && schoolName) {
        tokenUdiseSet.add(udiseCode);
        batch.set(docSnap.ref, {
          udiseCode,
          schoolName,
          enabled,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const school of GP_SCHOOLS) {
      const hasPassword =
        existingAccess[school.udiseCode]?.passwordSet === true || tokenUdiseSet.has(school.udiseCode);
      const isLocked = existingAccess[school.udiseCode]?.entryLocked === true;
      batch.set(doc(db, 'school_access', school.udiseCode), {
        udiseCode: school.udiseCode,
        schoolName: school.name,
        enabled,
        passwordSet: hasPassword,
        entryLocked: isLocked,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'school_access');
  }
}

export async function getAdminCredentialsRequired(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admin_access_config', 'primary'));
    if (!snap.exists()) return false;
    return snap.data().credentialsEnabled === true;
  } catch {
    return false;
  }
}

export async function loadAdminAccessSummaryForAdmin(): Promise<AdminAccessSummary> {
  try {
    const [cfgSnap, tokensSnap] = await Promise.all([
      getDoc(doc(db, 'admin_access_config', 'primary')),
      getDocs(query(collection(db, 'admin_auth_tokens'), limit(10))),
    ]);

    const activeToken = tokensSnap.docs.find((d) => d.data().enabled === true);
    const credentialsEnabled =
      cfgSnap.exists() && cfgSnap.data().credentialsEnabled === true && Boolean(activeToken);
    return {
      credentialsEnabled,
      loginId: activeToken ? String(activeToken.data().loginId ?? '') : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_auth_tokens');
  }
}

export async function verifyAdminLoginCredentials(
  loginId: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmedId = loginId.trim();
  if (!trimmedId) {
    return { ok: false, error: 'Please enter the Admin Login ID.' };
  }
  if (!password) {
    return { ok: false, error: 'Please enter the Admin Password.' };
  }

  try {
    const tokenId = await deriveAdminAuthTokenId(trimmedId, password);
    const snap = await getDoc(doc(db, 'admin_auth_tokens', tokenId));
    if (!snap.exists() || snap.data().enabled !== true) {
      return { ok: false, error: 'Invalid Admin Login ID or Password.' };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to verify Admin Login ID & Password.';
    return { ok: false, error: msg };
  }
}

export async function saveAdminLoginCredentialsByAdmin(params: {
  loginId: string;
  password: string;
  uid: string;
}): Promise<void> {
  const trimmedId = params.loginId.trim();
  const { password, uid } = params;

  if (trimmedId.length < 3 || trimmedId.length > 64) {
    throw new Error('Admin Login ID must be between 3 and 64 characters.');
  }
  if (password.length < 6 || password.length > 64) {
    throw new Error('Admin Password must be between 6 and 64 characters.');
  }

  const newTokenId = await deriveAdminAuthTokenId(trimmedId, password);
  try {
    const existingTokensSnap = await getDocs(query(collection(db, 'admin_auth_tokens'), limit(20)));
    const batch = writeBatch(db);

    for (const docSnap of existingTokensSnap.docs) {
      if (docSnap.id !== newTokenId) {
        batch.delete(docSnap.ref);
      }
    }

    batch.set(doc(db, 'admin_auth_tokens', newTokenId), {
      loginId: trimmedId,
      enabled: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'admin_access_config', 'primary'), {
      credentialsEnabled: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_auth_tokens');
  }
}

export async function disableAdminLoginCredentialsByAdmin(uid: string): Promise<void> {
  try {
    const existingTokensSnap = await getDocs(query(collection(db, 'admin_auth_tokens'), limit(20)));
    const batch = writeBatch(db);
    for (const docSnap of existingTokensSnap.docs) {
      batch.delete(docSnap.ref);
    }
    batch.set(doc(db, 'admin_access_config', 'primary'), {
      credentialsEnabled: false,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_access_config/primary');
  }
}
