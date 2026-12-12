import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  getGroupDefinition,
  MAX_TRACK_FIELD_EVENTS_PER_STUDENT,
  SPORTS_EVENTS,
} from '../data/events';
import { GP_SCHOOLS } from '../data/schools';
import type {
  SchoolEntryReceiptEntry,
  SchoolEntryReceiptRecord,
} from './accessControl';
import { formatDobDisplay, isValidDob } from './dateFormat';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AgeGroup,
  CompetitionLevel,
  EventId,
  Gender,
  ParticipantRecord,
} from '../types/sports';

export interface EntryRowInput {
  rowId: number;
  participantName: string;
  fatherName: string;
  dob: string;
  studentClass: string;
  gender: Gender;
  group: AgeGroup;
  event: EventId;
}

export interface AssignedEntryRow extends EntryRowInput {
  participantId: string;
  chestNo: number;
  studentKey: string;
}

export interface SubmitSchoolBatchResult {
  submissionId: string;
  assignedRows: AssignedEntryRow[];
  newlyAllocatedCount: number;
  reusedCount: number;
}

export interface SchoolChestRangeSummary {
  schoolName: string;
  startChestNo: number;
  endChestNo: number;
  uniqueStudents: number;
  totalEntries: number;
}

export interface SchoolWiseGenerationResult {
  schoolsProcessed: SchoolChestRangeSummary[];
  totalNewlyAllocated: number;
  totalUpdatedEntries: number;
}

export function getLevelCollections(level: CompetitionLevel) {
  return {
    counterCollection: 'chest_counters',
    counterDocId: level,
    registryCollection: `${level}_chest_registry`,
    submissionsCollection: `${level}_submissions`,
    participantsCollection: `${level}_participants`,
    resultsCollection: `${level}_results`,
  } as const;
}

/**
 * Returns the official SL rank (1..17) of a school for consistent school-by-school ordering.
 */
export function getSchoolOrderIndex(schoolName: string): number {
  const norm = normalizeIdentityPart(schoolName);
  const found = GP_SCHOOLS.find((s) => normalizeIdentityPart(s.name) === norm);
  return found ? found.sl : 999;
}

/**
 * Normalizes names/schools for duplicate student detection:
 * trims edges, collapses repeated spaces, and lowercases.
 */
export function normalizeIdentityPart(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Pure TypeScript SHA-256 hex digest (UTF-8) so student identity keys
 * are synchronous, collision-resistant, and identical across all runtimes.
 */
function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Builds a deterministic Firestore-safe identity key for a student within one competition level:
 * Same (Participant Name + Father's Name + School Name), ignoring case and extra whitespace,
 * produces the exact same studentKey. Different School Name always produces a different key.
 */
export function buildStudentIdentityKey(
  participantName: string,
  fatherName: string,
  schoolName: string,
): string {
  const canonical = [
    normalizeIdentityPart(participantName),
    normalizeIdentityPart(fatherName),
    normalizeIdentityPart(schoolName),
  ].join('|');
  return `stu_${sha256Hex(canonical).slice(0, 40)}`;
}

export function cleanField(value: string, maxLength: number): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLength);
}

export function validateBatchRows(rows: EntryRowInput[], schoolName: string): string | null {
  const cleanSchool = cleanField(schoolName, 160);
  if (!cleanSchool) {
    return 'Please select a School Name before submitting.';
  }
  if (rows.length === 0) {
    return 'Please enter at least one participant before submitting.';
  }

  const eventsByStudent = new Map<string, { displayName: string; events: Set<EventId> }>();
  const duplicateRowCheck = new Set<string>();
  const eventSlotCheck = new Map<string, { rowNum: number; studentName: string }>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const cleanName = cleanField(row.participantName, 120);
    const cleanFather = cleanField(row.fatherName, 120);

    if (!cleanName) {
      return `Row ${i + 1}: Participant's Name is required.`;
    }
    if (!cleanFather) {
      return `Row ${i + 1} (${cleanName}): Father's Name is required for automatic duplicate-safe Chest Number generation.`;
    }
    if (row.dob.trim() && !isValidDob(row.dob)) {
      return `Row ${i + 1} (${cleanName}): D.O.B must be in DD/MM/YYYY format (e.g. 15/08/2016).`;
    }

    const allowedEvents = getGroupDefinition(row.group).events;
    if (!allowedEvents.includes(row.event)) {
      return `Row ${i + 1} (${cleanName}): ${SPORTS_EVENTS[row.event]?.nameEn ?? row.event} is not valid for Group ${row.group}.`;
    }

    const slotKey = `${row.group}|${row.gender}|${row.event}`;
    const existingSlot = eventSlotCheck.get(slotKey);
    if (existingSlot) {
      const genderLabel = row.gender === 'boys' ? 'Boys' : 'Girls';
      const eventLabel = SPORTS_EVENTS[row.event]?.nameEn ?? row.event;
      return `Row ${i + 1} (${cleanName}): Group ${row.group} (${genderLabel}) – ${eventLabel} already has an entry in Row ${existingSlot.rowNum} (${existingSlot.studentName}). Only 1 entry per event is allowed per school in the same group.`;
    }
    eventSlotCheck.set(slotKey, { rowNum: i + 1, studentName: cleanName });

    const key = buildStudentIdentityKey(cleanName, cleanFather, cleanSchool);
    const duplicateKey = `${key}|${row.group}|${row.gender}|${row.event}`;
    if (duplicateRowCheck.has(duplicateKey)) {
      return `Duplicate entry found for ${cleanName} in Group ${row.group} (${SPORTS_EVENTS[row.event].nameEn}). Remove the duplicate row before submitting.`;
    }
    duplicateRowCheck.add(duplicateKey);

    const bucket = eventsByStudent.get(key) ?? {
      displayName: cleanName,
      events: new Set<EventId>(),
    };
    bucket.events.add(row.event);
    eventsByStudent.set(key, bucket);
  }

  // Enforce Yoga/Gymnastics exclusivity and maximum 2 Track/Field events per student
  for (const [, info] of eventsByStudent) {
    if (info.events.has('yoga') && info.events.size > 1) {
      return `Rule violation for ${info.displayName}: A student participating in Yoga cannot participate in any other event.`;
    }
    if (info.events.has('gymnastics') && info.events.size > 1) {
      return `Rule violation for ${info.displayName}: A student participating in Gymnastics cannot participate in any other event.`;
    }
    if (info.events.size > MAX_TRACK_FIELD_EVENTS_PER_STUDENT) {
      return `Rule violation for ${info.displayName}: A participant can participate in a maximum of ${MAX_TRACK_FIELD_EVENTS_PER_STUDENT} Track/Field events.`;
    }
  }

  return null;
}

/**
 * Submits a primary school's entry sheet directly to Firestore (`gp_submissions` + `gp_participants`),
 * saves a private `/school_entry_receipts/{tokenId}` snapshot for PDF download, and atomically locks
 * `/school_access/{udiseCode}` (`entryLocked: true`) so the school cannot edit or resubmit until
 * unlocked by the Admin in the Admin Panel.
 */
export async function submitSchoolPortalEntries(params: {
  schoolName: string;
  udiseCode: string;
  schoolTokenId: string;
  rows: EntryRowInput[];
  previousReceipt?: SchoolEntryReceiptRecord | null;
}): Promise<{
  submissionId: string;
  submittedCount: number;
  receipt: SchoolEntryReceiptRecord;
}> {
  const cleanSchool = cleanField(params.schoolName, 160);
  const cleanUdise = cleanField(params.udiseCode, 32);
  const tokenId = params.schoolTokenId.trim();

  if (!tokenId) {
    throw new Error('School login session expired. Please log in again.');
  }

  const validationError = validateBatchRows(params.rows, cleanSchool);
  if (validationError) {
    throw new Error(validationError);
  }

  const cols = getLevelCollections('gp');
  const submissionId = `school_sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const submissionRef = doc(db, cols.submissionsCollection, submissionId);

  const prevBySlotKey = new Map<string, SchoolEntryReceiptEntry>();
  if (params.previousReceipt) {
    for (const prevEntry of params.previousReceipt.entries) {
      const key = `${prevEntry.group}|${prevEntry.gender}|${prevEntry.event}`;
      prevBySlotKey.set(key, prevEntry);
    }
  }

  const batch = writeBatch(db);

  batch.set(submissionRef, {
    level: 'gp',
    submittedByUid: tokenId,
    unitName: cleanSchool,
    udiseCode: cleanUdise,
    participantCount: params.rows.length,
    status: params.previousReceipt ? 'updated' : 'submitted',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const safeUdise = cleanUdise.replace(/[^a-zA-Z0-9_-]/g, '') || 'school';
  const receiptEntries: SchoolEntryReceiptEntry[] = [];
  const retainedDocIds = new Set<string>();

  for (const row of params.rows) {
    const cleanName = cleanField(row.participantName, 120);
    const cleanFather = cleanField(row.fatherName, 120);
    const cleanDob = cleanField(formatDobDisplay(row.dob), 32);
    const cleanClass = cleanField(row.studentClass, 16);
    const studentKey = buildStudentIdentityKey(cleanName, cleanFather, cleanSchool);
    const slotKey = `${row.group}|${row.gender}|${row.event}`;
    const defaultSlotDocId = `slot_${safeUdise}_${row.group}_${row.gender}_${row.event}`;
    const prevEntry = prevBySlotKey.get(slotKey);
    const targetDocId = prevEntry?.slotDocId || defaultSlotDocId;
    const participantRef = doc(db, cols.participantsCollection, targetDocId);

    retainedDocIds.add(targetDocId);

    receiptEntries.push({
      slotDocId: targetDocId,
      chestNo: prevEntry?.chestNo ?? 0,
      participantName: cleanName,
      fatherName: cleanFather,
      dob: cleanDob,
      studentClass: cleanClass,
      gender: row.gender,
      group: row.group,
      event: row.event,
    });

    if (prevEntry && prevEntry.slotDocId) {
      const unchanged =
        prevEntry.participantName === cleanName &&
        prevEntry.fatherName === cleanFather &&
        prevEntry.dob === cleanDob &&
        prevEntry.studentClass === cleanClass &&
        prevEntry.gender === row.gender &&
        prevEntry.group === row.group &&
        prevEntry.event === row.event;

      if (!unchanged) {
        batch.update(participantRef, {
          submissionId,
          submittedByUid: tokenId,
          studentKey,
          studentName: cleanName,
          fatherName: cleanFather,
          dob: cleanDob,
          studentClass: cleanClass,
          group: row.group,
          gender: row.gender,
          events: [row.event],
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(participantRef, {
        level: 'gp',
        submissionId,
        submittedByUid: tokenId,
        chestNo: 0,
        studentKey,
        studentName: cleanName,
        fatherName: cleanFather,
        dob: cleanDob,
        studentClass: cleanClass,
        schoolName: cleanSchool,
        udiseCode: cleanUdise,
        group: row.group,
        gender: row.gender,
        events: [row.event],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  // Delete any previously submitted rows that the school removed or moved to another event
  // (Admin Console automatically reschedules Chest Numbers school-by-school according to rules)
  if (params.previousReceipt) {
    for (const prevEntry of params.previousReceipt.entries) {
      if (!prevEntry.slotDocId || retainedDocIds.has(prevEntry.slotDocId)) {
        continue;
      }
      batch.delete(doc(db, cols.participantsCollection, prevEntry.slotDocId));
    }
  }

  // Save private entry receipt snapshot keyed by school tokenId for PDF download anytime
  batch.set(doc(db, 'school_entry_receipts', tokenId), {
    udiseCode: cleanUdise,
    schoolName: cleanSchool,
    submissionId,
    submittedByUid: tokenId,
    participantCount: receiptEntries.length,
    entries: receiptEntries,
    updatedAt: serverTimestamp(),
  });

  // Atomically lock this school's entry portal until Admin unlocks it in Admin Panel
  batch.update(doc(db, 'school_access', cleanUdise), {
    entryLocked: true,
    updatedByUid: tokenId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const receipt: SchoolEntryReceiptRecord = {
      udiseCode: cleanUdise,
      schoolName: cleanSchool,
      submissionId,
      submittedByUid: tokenId,
      participantCount: receiptEntries.length,
      entries: receiptEntries,
    };
    return {
      submissionId,
      submittedCount: params.rows.length,
      receipt,
    };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    if (rawMsg.includes('permission-denied') || rawMsg.includes('Missing or insufficient permissions')) {
      throw new Error(
        'Submission blocked: either this school is currently locked after Final Submit (ask the Admin to Unlock in Admin Panel) or login access was disabled.',
      );
    }
    handleFirestoreError(error, OperationType.WRITE, cols.participantsCollection);
  }
}

/**
 * Adds participant entries for a school:
 * - If the student ALREADY has a permanently assigned Chest Number in this competition level,
 *   the new event row immediately inherits that exact permanent Chest Number.
 * - If the student is new and `assignImmediately` is false (default for incremental entry),
 *   the row is saved with `chestNo = 0` (Pending) so all entries of that school receive
 *   consecutive Chest Numbers together when school-wise generation runs.
 * - If `assignImmediately` is true (e.g., submitting a completed school batch),
 *   consecutive serial Chest Numbers are allocated immediately for that entire school.
 */
export async function submitSchoolEntriesWithChestNumbers(params: {
  level: CompetitionLevel;
  schoolName: string;
  udiseCode: string;
  uid: string;
  rows: EntryRowInput[];
  submissionPrefix?: string;
  assignImmediately?: boolean;
}): Promise<SubmitSchoolBatchResult> {
  const { level, uid, rows, submissionPrefix = 'sub', assignImmediately = false } = params;
  const cleanSchool = cleanField(params.schoolName, 160);
  const cleanUdise = cleanField(params.udiseCode, 32);

  const validationError = validateBatchRows(rows, cleanSchool);
  if (validationError) {
    throw new Error(validationError);
  }

  const cols = getLevelCollections(level);
  const counterRef = doc(db, cols.counterCollection, cols.counterDocId);
  const submissionId = `${submissionPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const submissionRef = doc(db, cols.submissionsCollection, submissionId);

  const preparedRows = rows.map((row) => {
    const cleanName = cleanField(row.participantName, 120);
    const cleanFather = cleanField(row.fatherName, 120);
    const studentKey = buildStudentIdentityKey(cleanName, cleanFather, cleanSchool);
    const participantRef = doc(collection(db, cols.participantsCollection));
    return {
      row,
      cleanName,
      cleanFather,
      cleanDob: cleanField(formatDobDisplay(row.dob), 32),
      cleanClass: cleanField(row.studentClass, 16),
      studentKey,
      participantRef,
    };
  });

  const uniqueKeysInOrder: string[] = [];
  const seenKeys = new Set<string>();
  for (const item of preparedRows) {
    if (!seenKeys.has(item.studentKey)) {
      seenKeys.add(item.studentKey);
      uniqueKeysInOrder.push(item.studentKey);
    }
  }

  try {
    return await runTransaction(db, async (tx) => {
      // 1. READS FIRST
      const counterSnap = assignImmediately ? await tx.get(counterRef) : null;
      const registrySnaps = await Promise.all(
        uniqueKeysInOrder.map((key) => tx.get(doc(db, cols.registryCollection, key))),
      );

      // 2. COMPUTE ASSIGNMENTS
      let currentCounter = counterSnap?.exists()
        ? Number(counterSnap.data().lastAssigned ?? 0)
        : 0;
      const chestNoByKey = new Map<string, number>();
      const newRegistryKeys: { key: string; chestNo: number }[] = [];
      let reusedCount = 0;

      for (let i = 0; i < uniqueKeysInOrder.length; i++) {
        const key = uniqueKeysInOrder[i];
        const snap = registrySnaps[i];
        if (snap.exists()) {
          chestNoByKey.set(key, Number(snap.data().chestNo));
          reusedCount += 1;
        } else if (assignImmediately) {
          currentCounter += 1;
          chestNoByKey.set(key, currentCounter);
          newRegistryKeys.push({ key, chestNo: currentCounter });
        } else {
          chestNoByKey.set(key, 0); // Pending school-wise consecutive generation
        }
      }

      // 3. WRITES SECOND
      if (newRegistryKeys.length > 0) {
        tx.set(counterRef, {
          level,
          lastAssigned: currentCounter,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });

        for (const reg of newRegistryKeys) {
          tx.set(doc(db, cols.registryCollection, reg.key), {
            level,
            studentKey: reg.key,
            chestNo: reg.chestNo,
            schoolName: cleanSchool,
            udiseCode: cleanUdise,
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.set(submissionRef, {
        level,
        submittedByUid: uid,
        unitName: cleanSchool,
        udiseCode: cleanUdise,
        participantCount: preparedRows.length,
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const assignedRows: AssignedEntryRow[] = preparedRows.map((item) => {
        const chestNo = chestNoByKey.get(item.studentKey) ?? 0;
        tx.set(item.participantRef, {
          level,
          submissionId,
          submittedByUid: uid,
          chestNo,
          studentKey: item.studentKey,
          studentName: item.cleanName,
          fatherName: item.cleanFather,
          dob: item.cleanDob,
          studentClass: item.cleanClass,
          schoolName: cleanSchool,
          udiseCode: cleanUdise,
          group: item.row.group,
          gender: item.row.gender,
          events: [item.row.event],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return {
          ...item.row,
          participantName: item.cleanName,
          fatherName: item.cleanFather,
          dob: item.cleanDob,
          studentClass: item.cleanClass,
          participantId: item.participantRef.id,
          chestNo,
          studentKey: item.studentKey,
        };
      });

      return {
        submissionId,
        assignedRows,
        newlyAllocatedCount: newRegistryKeys.length,
        reusedCount,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cols.participantsCollection);
  }
}

/**
 * Generates permanent serial Chest Numbers STRICTLY SCHOOL-BY-SCHOOL:
 * - Processes pending (chestNo === 0) participants school by school in official School SL order (01 -> 17),
 *   or for a single completed school if `targetSchoolName` is specified.
 * - Every unique student in School A gets consecutive Chest Numbers (same student across multiple events
 *   receives the exact same Chest Number).
 * - Only AFTER School A is 100% complete does the next school start with the next consecutive serial number.
 * - Permanently persists counter, registry, and participant Chest Numbers in Firestore.
 * - Existing Chest Numbers (>= 1) are NEVER recalculated or modified.
 */
export async function generateSchoolWiseChestNumbers(params: {
  level: CompetitionLevel;
  uid: string;
  pendingParticipants: ParticipantRecord[];
  targetSchoolName?: string;
}): Promise<SchoolWiseGenerationResult> {
  const { level, uid, targetSchoolName } = params;
  const pending = params.pendingParticipants.filter((p) => {
    if (p.chestNo > 0) return false;
    if (targetSchoolName && p.schoolName !== targetSchoolName) return false;
    return true;
  });

  if (pending.length === 0) {
    throw new Error('No pending participants found for Chest Number generation.');
  }

  // Group pending entries strictly by School, sorted in official School SL order (01 -> 17)
  const schoolGroupsMap = new Map<string, ParticipantRecord[]>();
  for (const p of pending) {
    const list = schoolGroupsMap.get(p.schoolName) ?? [];
    list.push(p);
    schoolGroupsMap.set(p.schoolName, list);
  }

  const orderedSchools = Array.from(schoolGroupsMap.entries()).sort(([schoolA], [schoolB]) => {
    const rankA = getSchoolOrderIndex(schoolA);
    const rankB = getSchoolOrderIndex(schoolB);
    if (rankA !== rankB) return rankA - rankB;
    return schoolA.localeCompare(schoolB);
  });

  // Within each school, sort cleanly (Group A->E, Boys->Girls, Name) so chest numbers are neatly ordered
  const orderedSchoolEntries = orderedSchools.map(([schoolName, list]) => {
    const sorted = [...list].sort((a, b) => {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
      if (a.gender !== b.gender) return a.gender.localeCompare(b.gender);
      const nameCmp = a.studentName.localeCompare(b.studentName);
      if (nameCmp !== 0) return nameCmp;
      return a.fatherName.localeCompare(b.fatherName);
    });
    return { schoolName, entries: sorted };
  });

  // Collect all unique studentKeys in strict school-by-school order
  const uniqueStudentsInSchoolOrder: {
    studentKey: string;
    schoolName: string;
    udiseCode: string;
  }[] = [];
  const seenKeySet = new Set<string>();

  for (const schoolBlock of orderedSchoolEntries) {
    for (const p of schoolBlock.entries) {
      if (!seenKeySet.has(p.studentKey)) {
        seenKeySet.add(p.studentKey);
        uniqueStudentsInSchoolOrder.push({
          studentKey: p.studentKey,
          schoolName: p.schoolName,
          udiseCode: p.udiseCode,
        });
      }
    }
  }

  const allPendingEntries = orderedSchoolEntries.flatMap((b) => b.entries);
  const cols = getLevelCollections(level);
  const counterRef = doc(db, cols.counterCollection, cols.counterDocId);

  try {
    return await runTransaction(db, async (tx) => {
      // 1. READS FIRST
      const counterSnap = await tx.get(counterRef);
      const registrySnaps = await Promise.all(
        uniqueStudentsInSchoolOrder.map((u) =>
          tx.get(doc(db, cols.registryCollection, u.studentKey)),
        ),
      );
      const participantSnaps = await Promise.all(
        allPendingEntries.map((p) => tx.get(doc(db, cols.participantsCollection, p.id))),
      );

      // 2. ALLOCATE CONSECUTIVELY SCHOOL BY SCHOOL
      let currentCounter = counterSnap.exists()
        ? Number(counterSnap.data().lastAssigned ?? 0)
        : 0;
      const chestNoByKey = new Map<string, number>();
      const newRegistryDocs: {
        studentKey: string;
        chestNo: number;
        schoolName: string;
        udiseCode: string;
      }[] = [];

      for (let i = 0; i < uniqueStudentsInSchoolOrder.length; i++) {
        const stu = uniqueStudentsInSchoolOrder[i];
        const snap = registrySnaps[i];
        if (snap.exists()) {
          chestNoByKey.set(stu.studentKey, Number(snap.data().chestNo));
        } else {
          currentCounter += 1;
          chestNoByKey.set(stu.studentKey, currentCounter);
          newRegistryDocs.push({
            studentKey: stu.studentKey,
            chestNo: currentCounter,
            schoolName: stu.schoolName,
            udiseCode: stu.udiseCode,
          });
        }
      }

      // 3. WRITES SECOND
      if (newRegistryDocs.length > 0) {
        tx.set(counterRef, {
          level,
          lastAssigned: currentCounter,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });

        for (const reg of newRegistryDocs) {
          tx.set(doc(db, cols.registryCollection, reg.studentKey), {
            level,
            studentKey: reg.studentKey,
            chestNo: reg.chestNo,
            schoolName: reg.schoolName,
            udiseCode: reg.udiseCode,
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const stillPendingIds = new Set<string>();
      for (let i = 0; i < allPendingEntries.length; i++) {
        const snap = participantSnaps[i];
        if (!snap.exists()) continue;
        if (Number(snap.data().chestNo ?? 0) !== 0) continue; // Already assigned — never overwrite!
        const entry = allPendingEntries[i];
        const assignedChestNo = chestNoByKey.get(entry.studentKey);
        if (!assignedChestNo) continue;

        stillPendingIds.add(entry.id);
        tx.update(doc(db, cols.participantsCollection, entry.id), {
          chestNo: assignedChestNo,
          updatedAt: serverTimestamp(),
        });
      }

      // Build human-readable per-school range summary
      const schoolsProcessed: SchoolChestRangeSummary[] = [];
      for (const schoolBlock of orderedSchoolEntries) {
        const updatedInSchool = schoolBlock.entries.filter((e) => stillPendingIds.has(e.id));
        if (updatedInSchool.length === 0) continue;
        const chestNos = updatedInSchool
          .map((e) => chestNoByKey.get(e.studentKey) ?? 0)
          .filter((n) => n > 0);
        const uniqueNums = new Set(chestNos);
        schoolsProcessed.push({
          schoolName: schoolBlock.schoolName,
          startChestNo: Math.min(...chestNos),
          endChestNo: Math.max(...chestNos),
          uniqueStudents: uniqueNums.size,
          totalEntries: updatedInSchool.length,
        });
      }

      return {
        schoolsProcessed,
        totalNewlyAllocated: newRegistryDocs.length,
        totalUpdatedEntries: stillPendingIds.size,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cols.participantsCollection);
  }
}

/**
 * Updates an existing participant record while strictly preserving its original permanent Chest Number.
 * - If pending (chestNo == 0): updates details cleanly and keeps chestNo = 0.
 * - If already assigned (chestNo >= 1): keeps chestNo immutable and registers the corrected
 *   identity alias pointing to the SAME original Chest Number.
 */
export async function updateParticipantRetainingChestNo(params: {
  level: CompetitionLevel;
  participant: ParticipantRecord;
  uid: string;
  updates: {
    studentName: string;
    fatherName: string;
    dob: string;
    studentClass: string;
    schoolName: string;
    udiseCode: string;
    group: AgeGroup;
    gender: Gender;
    event: EventId;
  };
}): Promise<ParticipantRecord> {
  const { level, participant, uid, updates } = params;
  const cleanName = cleanField(updates.studentName, 120);
  const cleanFather = cleanField(updates.fatherName, 120);
  const cleanSchool = cleanField(updates.schoolName, 160);
  const cleanUdise = cleanField(updates.udiseCode, 32);
  const cleanDob = cleanField(formatDobDisplay(updates.dob), 32);
  const cleanClass = cleanField(updates.studentClass, 16);

  if (!cleanName) {
    throw new Error("Participant's Name cannot be empty.");
  }
  if (!cleanSchool) {
    throw new Error('School Name cannot be empty.');
  }
  if (cleanDob && !isValidDob(cleanDob)) {
    throw new Error('D.O.B must be in DD/MM/YYYY format (e.g. 15/08/2016).');
  }

  const allowedEvents = getGroupDefinition(updates.group).events;
  if (!allowedEvents.includes(updates.event)) {
    throw new Error(
      `${SPORTS_EVENTS[updates.event]?.nameEn ?? updates.event} is not valid for Group ${updates.group}.`,
    );
  }

  const cols = getLevelCollections(level);
  const partRef = doc(db, cols.participantsCollection, participant.id);
  const nextStudentKey = buildStudentIdentityKey(cleanName, cleanFather, cleanSchool);
  const nextRegRef = doc(db, cols.registryCollection, nextStudentKey);
  const oldRegRef = doc(db, cols.registryCollection, participant.studentKey);

  try {
    return await runTransaction(db, async (tx) => {
      const partSnap = await tx.get(partRef);
      if (!partSnap.exists()) {
        throw new Error('Participant record no longer exists.');
      }
      const existingData = partSnap.data();
      const permanentChestNo = Number(existingData.chestNo ?? 0);
      const existingStudentKey = String(existingData.studentKey);

      let finalStudentKey = existingStudentKey;

      if (permanentChestNo === 0) {
        // Pending entry: simply update the normalized identity key so future generation groups correctly
        finalStudentKey = nextStudentKey;
      } else {
        const nextRegSnap =
          nextStudentKey !== existingStudentKey ? await tx.get(nextRegRef) : null;
        const oldRegSnap = await tx.get(oldRegRef);

        if (nextStudentKey !== existingStudentKey) {
          if (!nextRegSnap?.exists()) {
            // Register corrected name alias pointing to the EXACT original permanent Chest Number
            tx.set(nextRegRef, {
              level,
              studentKey: nextStudentKey,
              chestNo: permanentChestNo,
              schoolName: cleanSchool,
              udiseCode: cleanUdise,
              createdByUid: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            finalStudentKey = nextStudentKey;
          } else if (Number(nextRegSnap.data().chestNo) === permanentChestNo) {
            finalStudentKey = nextStudentKey;
          }
        } else if (!oldRegSnap.exists()) {
          tx.set(oldRegRef, {
            level,
            studentKey: existingStudentKey,
            chestNo: permanentChestNo,
            schoolName: cleanSchool,
            udiseCode: cleanUdise,
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(partRef, {
        studentKey: finalStudentKey,
        studentName: cleanName,
        fatherName: cleanFather,
        dob: cleanDob,
        studentClass: cleanClass,
        schoolName: cleanSchool,
        udiseCode: cleanUdise,
        group: updates.group,
        gender: updates.gender,
        events: [updates.event],
        updatedAt: serverTimestamp(),
      });

      return {
        ...participant,
        chestNo: permanentChestNo,
        studentKey: finalStudentKey,
        studentName: cleanName,
        fatherName: cleanFather,
        dob: cleanDob,
        studentClass: cleanClass,
        schoolName: cleanSchool,
        udiseCode: cleanUdise,
        group: updates.group,
        gender: updates.gender,
        events: [updates.event],
      };
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${cols.participantsCollection}/${participant.id}`,
    );
  }
}

export interface DeleteRescheduleResult {
  rescheduled: boolean;
  updatedEntriesCount: number;
  newHighestChestNo: number;
  removedSubmissionsCount: number;
}

/**
 * Deletes any submission records in `{level}_submissions` that have zero remaining
 * participant entries in `{level}_participants` (and, for GP level, deletes stale
 * `school_entry_receipts` for schools that have zero remaining entries).
 * Ensures that deleting all entries (for a school or globally) resets submissions to 0.
 */
export async function cleanupOrphanedSubmissionsAndReceipts(params: {
  level: CompetitionLevel;
  remainingParticipants: ParticipantRecord[];
}): Promise<{ removedSubmissionsCount: number; removedReceiptsCount: number }> {
  const { level, remainingParticipants } = params;
  const cols = getLevelCollections(level);

  const activeSubmissionIds = new Set(
    remainingParticipants.map((p) => p.submissionId.trim()).filter(Boolean),
  );
  const activeUdiseCodes = new Set(
    remainingParticipants.map((p) => p.udiseCode.trim()).filter(Boolean),
  );

  try {
    const [subSnap, receiptSnap] = await Promise.all([
      getDocs(query(collection(db, cols.submissionsCollection), limit(200))),
      level === 'gp'
        ? getDocs(query(collection(db, 'school_entry_receipts'), limit(200)))
        : Promise.resolve(null),
    ]);

    const refsToDelete: ReturnType<typeof doc>[] = [];
    let removedSubmissionsCount = 0;
    let removedReceiptsCount = 0;

    for (const subDoc of subSnap.docs) {
      if (remainingParticipants.length === 0 || !activeSubmissionIds.has(subDoc.id)) {
        refsToDelete.push(subDoc.ref);
        removedSubmissionsCount += 1;
      }
    }

    if (receiptSnap) {
      for (const recDoc of receiptSnap.docs) {
        const recUdise = String(recDoc.data().udiseCode ?? '').trim();
        if (
          remainingParticipants.length === 0 ||
          !recUdise ||
          !activeUdiseCodes.has(recUdise)
        ) {
          refsToDelete.push(recDoc.ref);
          removedReceiptsCount += 1;
        }
      }
    }

    // Commit in safe chunks (Firestore max 500 writes per batch)
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const chunk = refsToDelete.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return { removedSubmissionsCount, removedReceiptsCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, cols.submissionsCollection);
  }
}

/**
 * Deletes a participant entry and, if that student has no other remaining event rows
 * in this competition level, atomically reschedules all higher Chest Numbers down by 1
 * (preserving school-by-school consecutive order with zero gaps) and updates the counter
 * and registry in Firestore. Also cleans up any now-empty submission records.
 */
export async function deleteParticipantAndRescheduleChestNumbers(params: {
  level: CompetitionLevel;
  participantToDelete: ParticipantRecord;
  allParticipants: ParticipantRecord[];
  uid: string;
}): Promise<DeleteRescheduleResult> {
  const { level, participantToDelete, allParticipants, uid } = params;
  const cols = getLevelCollections(level);
  const partRef = doc(db, cols.participantsCollection, participantToDelete.id);
  const remainingParticipants = allParticipants.filter((p) => p.id !== participantToDelete.id);

  // If entry was pending (chestNo == 0), simply delete it — no rescheduling needed
  if (participantToDelete.chestNo <= 0) {
    try {
      await deleteDoc(partRef);
      const cleanup = await cleanupOrphanedSubmissionsAndReceipts({
        level,
        remainingParticipants,
      });
      return {
        rescheduled: false,
        updatedEntriesCount: 0,
        newHighestChestNo: 0,
        removedSubmissionsCount: cleanup.removedSubmissionsCount,
      };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${cols.participantsCollection}/${participantToDelete.id}`,
      );
    }
  }

  const remainingAssigned = remainingParticipants
    .filter((p) => p.chestNo > 0)
    .sort((a, b) => {
      if (a.chestNo !== b.chestNo) return a.chestNo - b.chestNo;
      return a.studentName.localeCompare(b.studentName);
    });

  // If the same student still participates in another event row, keep their Chest No. unchanged
  const stillHasOtherEvent = remainingAssigned.some(
    (p) =>
      p.studentKey === participantToDelete.studentKey ||
      p.chestNo === participantToDelete.chestNo,
  );

  if (stillHasOtherEvent) {
    try {
      await deleteDoc(partRef);
      const cleanup = await cleanupOrphanedSubmissionsAndReceipts({
        level,
        remainingParticipants,
      });
      const maxChest = remainingAssigned.reduce((m, p) => Math.max(m, p.chestNo), 0);
      return {
        rescheduled: false,
        updatedEntriesCount: 0,
        newHighestChestNo: maxChest,
        removedSubmissionsCount: cleanup.removedSubmissionsCount,
      };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${cols.participantsCollection}/${participantToDelete.id}`,
      );
    }
  }

  // Build dense 1..N mapping preserving exact existing school-by-school Chest No. order
  const newChestByStudentKey = new Map<string, number>();
  const oldChestByStudentKey = new Map<string, number>();
  const sampleParticipantByKey = new Map<string, ParticipantRecord>();
  let nextSerial = 0;

  for (const p of remainingAssigned) {
    if (!newChestByStudentKey.has(p.studentKey)) {
      nextSerial += 1;
      newChestByStudentKey.set(p.studentKey, nextSerial);
      oldChestByStudentKey.set(p.studentKey, p.chestNo);
      sampleParticipantByKey.set(p.studentKey, p);
    }
  }

  const changedKeys: string[] = [];
  for (const [key, newNo] of newChestByStudentKey.entries()) {
    if (oldChestByStudentKey.get(key) !== newNo) {
      changedKeys.push(key);
    }
  }

  const entriesToUpdate = remainingAssigned.filter(
    (p) => newChestByStudentKey.get(p.studentKey) !== p.chestNo,
  );

  const counterRef = doc(db, cols.counterCollection, cols.counterDocId);
  const deletedRegRef = doc(db, cols.registryCollection, participantToDelete.studentKey);

  try {
    await runTransaction(db, async (tx) => {
      // 1. READS FIRST
      const counterSnap = await tx.get(counterRef);
      const deletedRegSnap = await tx.get(deletedRegRef);
      const changedRegSnaps = await Promise.all(
        changedKeys.map((key) => tx.get(doc(db, cols.registryCollection, key))),
      );

      // 2. WRITES SECOND (ATOMIC DELETE + RESCHEDULE)
      tx.delete(partRef);

      if (deletedRegSnap.exists()) {
        tx.delete(deletedRegRef);
      }

      if (counterSnap.exists()) {
        tx.update(counterRef, {
          lastAssigned: nextSerial,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          level,
          lastAssigned: nextSerial,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      }

      for (let i = 0; i < changedKeys.length; i++) {
        const key = changedKeys[i];
        const newChestNo = newChestByStudentKey.get(key)!;
        const regRef = doc(db, cols.registryCollection, key);
        const regSnap = changedRegSnaps[i];
        const sample = sampleParticipantByKey.get(key)!;

        if (regSnap.exists()) {
          tx.update(regRef, {
            chestNo: newChestNo,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(regRef, {
            level,
            studentKey: key,
            chestNo: newChestNo,
            schoolName: sample.schoolName,
            udiseCode: sample.udiseCode,
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      for (const entry of entriesToUpdate) {
        const newChestNo = newChestByStudentKey.get(entry.studentKey)!;
        tx.update(doc(db, cols.participantsCollection, entry.id), {
          chestNo: newChestNo,
          updatedAt: serverTimestamp(),
        });
      }
    });

    const cleanup = await cleanupOrphanedSubmissionsAndReceipts({
      level,
      remainingParticipants,
    });

    return {
      rescheduled: true,
      updatedEntriesCount: entriesToUpdate.length,
      newHighestChestNo: nextSerial,
      removedSubmissionsCount: cleanup.removedSubmissionsCount,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${cols.participantsCollection}/${participantToDelete.id}`,
    );
  }
}

export interface RuleBasedChestPlan {
  needsReschedule: boolean;
  targetParticipants: ParticipantRecord[];
  assignedByStudentKey: Map<
    string,
    { chestNo: number; schoolName: string; udiseCode: string }
  >;
  participantUpdates: Array<{
    id: string;
    newChestNo: number;
    newStudentKey: string;
  }>;
  totalUniqueStudents: number;
  schoolsProcessed: SchoolChestRangeSummary[];
}

export interface RuleBasedRescheduleResult {
  updatedEntriesCount: number;
  uniqueStudentsCount: number;
  schoolsProcessed: SchoolChestRangeSummary[];
}

/**
 * Computes the exact rule-compliant Chest Number schedule:
 * 1. Schools ordered strictly by official SL (01 -> 17) so every school's Chest Numbers form one contiguous range.
 * 2. Within each school: sorted by Group (A -> E), Boys/Girls, Student Name, Father's Name.
 * 3. Same student (Name + Father's Name + School) across multiple events shares the EXACT SAME Chest Number.
 * 4. Dense 1..N sequence with zero gaps and zero cross-school interleaving.
 *
 * When `includeAllSchools` is false (automatic mode), only schools that already have at least one
 * assigned Chest Number (`chestNo > 0`) are included — preserving untouched pending schools as Pending
 * while rescheduling any updated, added, or removed entries in already-numbered schools.
 */
export function planRuleBasedChestReschedule(
  allParticipants: ParticipantRecord[],
  options?: { includeAllSchools?: boolean },
): RuleBasedChestPlan {
  const includeAllSchools = options?.includeAllSchools === true;

  const assignedSchoolNorms = new Set<string>();
  for (const p of allParticipants) {
    if (p.chestNo > 0) {
      assignedSchoolNorms.add(normalizeIdentityPart(p.schoolName));
    }
  }

  const targetParticipants = includeAllSchools
    ? [...allParticipants]
    : assignedSchoolNorms.size === 0
      ? []
      : allParticipants.filter((p) => assignedSchoolNorms.has(normalizeIdentityPart(p.schoolName)));

  if (targetParticipants.length === 0) {
    return {
      needsReschedule: false,
      targetParticipants: [],
      assignedByStudentKey: new Map(),
      participantUpdates: [],
      totalUniqueStudents: 0,
      schoolsProcessed: [],
    };
  }

  // Group strictly by school and sort schools in official SL order (01 -> 17)
  const schoolBuckets = new Map<string, ParticipantRecord[]>();
  for (const p of targetParticipants) {
    const key = p.schoolName.trim();
    const list = schoolBuckets.get(key) ?? [];
    list.push(p);
    schoolBuckets.set(key, list);
  }

  const orderedSchools = Array.from(schoolBuckets.entries()).sort(([schoolA], [schoolB]) => {
    const rankA = getSchoolOrderIndex(schoolA);
    const rankB = getSchoolOrderIndex(schoolB);
    if (rankA !== rankB) return rankA - rankB;
    return schoolA.localeCompare(schoolB);
  });

  const assignedByStudentKey = new Map<
    string,
    { chestNo: number; schoolName: string; udiseCode: string }
  >();
  const participantUpdates: Array<{
    id: string;
    newChestNo: number;
    newStudentKey: string;
  }> = [];
  const schoolsProcessed: SchoolChestRangeSummary[] = [];

  let nextSerial = 0;

  for (const [schoolName, schoolRows] of orderedSchools) {
    const sortedRows = [...schoolRows].sort((a, b) => {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
      if (a.gender !== b.gender) return a.gender.localeCompare(b.gender);
      const nameCmp = a.studentName.localeCompare(b.studentName, undefined, { sensitivity: 'base' });
      if (nameCmp !== 0) return nameCmp;
      const fatherCmp = a.fatherName.localeCompare(b.fatherName, undefined, {
        sensitivity: 'base',
      });
      if (fatherCmp !== 0) return fatherCmp;
      return a.id.localeCompare(b.id);
    });

    const schoolChestNos: number[] = [];
    for (const row of sortedRows) {
      const canonicalKey = buildStudentIdentityKey(
        row.studentName,
        row.fatherName,
        row.schoolName,
      );
      let assigned = assignedByStudentKey.get(canonicalKey);
      if (!assigned) {
        nextSerial += 1;
        assigned = {
          chestNo: nextSerial,
          schoolName: row.schoolName,
          udiseCode: row.udiseCode,
        };
        assignedByStudentKey.set(canonicalKey, assigned);
      }

      schoolChestNos.push(assigned.chestNo);

      if (row.chestNo !== assigned.chestNo || row.studentKey !== canonicalKey) {
        participantUpdates.push({
          id: row.id,
          newChestNo: assigned.chestNo,
          newStudentKey: canonicalKey,
        });
      }
    }

    if (schoolChestNos.length > 0) {
      schoolsProcessed.push({
        schoolName,
        startChestNo: Math.min(...schoolChestNos),
        endChestNo: Math.max(...schoolChestNos),
        uniqueStudents: new Set(schoolChestNos).size,
        totalEntries: schoolChestNos.length,
      });
    }
  }

  return {
    needsReschedule: participantUpdates.length > 0,
    targetParticipants,
    assignedByStudentKey,
    participantUpdates,
    totalUniqueStudents: nextSerial,
    schoolsProcessed,
  };
}

/**
 * Reschedules Chest Numbers across Firestore (`chest_counters`, `gp_chest_registry`, and `gp_participants`)
 * strictly according to official GP rules: school-by-school consecutive blocks (SL 01 -> 17),
 * identical Chest Number for the same student across multiple events, and zero gaps.
 */
export async function rescheduleChestNumbersByRule(params: {
  level: CompetitionLevel;
  participants: ParticipantRecord[];
  uid: string;
  includeAllSchools?: boolean;
}): Promise<RuleBasedRescheduleResult> {
  const { level, participants, uid, includeAllSchools = false } = params;
  const cols = getLevelCollections(level);
  const plan = planRuleBasedChestReschedule(participants, { includeAllSchools });

  if (plan.targetParticipants.length === 0) {
    return {
      updatedEntriesCount: 0,
      uniqueStudentsCount: 0,
      schoolsProcessed: [],
    };
  }

  const counterRef = doc(db, cols.counterCollection, cols.counterDocId);

  try {
    const [counterSnap, existingRegSnap] = await Promise.all([
      getDoc(counterRef),
      getDocs(query(collection(db, cols.registryCollection), limit(1000))),
    ]);

    const existingRegByKey = new Map<string, number>();
    for (const regDoc of existingRegSnap.docs) {
      existingRegByKey.set(regDoc.id, Number(regDoc.data().chestNo ?? 0));
    }

    // Step 1: Update chest_counters and gp_chest_registry first so getAfter/existsAfter checks always pass
    type WriteOp = (b: ReturnType<typeof writeBatch>) => void;
    const registryAndCounterOps: WriteOp[] = [];

    const currentCounterVal = counterSnap.exists()
      ? Number(counterSnap.data().lastAssigned ?? -1)
      : -1;
    // Set counter to at least max(currentCounterVal, totalUniqueStudents) during registry updates,
    // and finalize to exact totalUniqueStudents at the end so chestNo <= lastAssigned always holds!
    const safeUpperCounter = Math.max(currentCounterVal, plan.totalUniqueStudents);

    if (!counterSnap.exists()) {
      registryAndCounterOps.push((b) =>
        b.set(counterRef, {
          level,
          lastAssigned: safeUpperCounter,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        }),
      );
    } else if (safeUpperCounter !== currentCounterVal) {
      registryAndCounterOps.push((b) =>
        b.update(counterRef, {
          lastAssigned: safeUpperCounter,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        }),
      );
    }

    for (const [studentKey, info] of plan.assignedByStudentKey.entries()) {
      const prevNo = existingRegByKey.get(studentKey);
      const regRef = doc(db, cols.registryCollection, studentKey);
      if (prevNo === undefined) {
        registryAndCounterOps.push((b) =>
          b.set(regRef, {
            level,
            studentKey,
            chestNo: info.chestNo,
            schoolName: info.schoolName,
            udiseCode: info.udiseCode,
            createdByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      } else if (prevNo !== info.chestNo) {
        registryAndCounterOps.push((b) =>
          b.update(regRef, {
            chestNo: info.chestNo,
            schoolName: info.schoolName,
            udiseCode: info.udiseCode,
            updatedAt: serverTimestamp(),
          }),
        );
      }
    }

    // Delete obsolete registry docs that no longer belong to any assigned student
    for (const regDoc of existingRegSnap.docs) {
      if (!plan.assignedByStudentKey.has(regDoc.id)) {
        registryAndCounterOps.push((b) => b.delete(regDoc.ref));
      }
    }

    // Finalize counter to exact dense totalUniqueStudents after registry is clean
    const finalCounterOps: WriteOp[] = [];
    if (safeUpperCounter !== plan.totalUniqueStudents) {
      finalCounterOps.push((b) =>
        b.update(counterRef, {
          lastAssigned: plan.totalUniqueStudents,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        }),
      );
    }

    // Step 2: Update all participants whose chestNo or studentKey changed
    const participantOps: WriteOp[] = plan.participantUpdates.map((upd) => (b) => {
      b.update(doc(db, cols.participantsCollection, upd.id), {
        chestNo: upd.newChestNo,
        studentKey: upd.newStudentKey,
        updatedAt: serverTimestamp(),
      });
    });

    const commitOpsInChunks = async (ops: WriteOp[]) => {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const chunk = ops.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const op of chunk) op(batch);
        await batch.commit();
      }
    };

    // If everything fits in a single atomic batch (<= 400 writes), commit in 1 atomic batch!
    const totalOpsCount =
      registryAndCounterOps.length + participantOps.length + finalCounterOps.length;
    if (totalOpsCount > 0 && totalOpsCount <= 400 && finalCounterOps.length === 0) {
      await commitOpsInChunks([...registryAndCounterOps, ...participantOps]);
    } else {
      if (registryAndCounterOps.length > 0) {
        await commitOpsInChunks(registryAndCounterOps);
      }
      if (participantOps.length > 0) {
        await commitOpsInChunks(participantOps);
      }
      if (finalCounterOps.length > 0) {
        await commitOpsInChunks(finalCounterOps);
      }
    }

    return {
      updatedEntriesCount: plan.participantUpdates.length,
      uniqueStudentsCount: plan.totalUniqueStudents,
      schoolsProcessed: plan.schoolsProcessed,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cols.participantsCollection);
  }
}

/**
 * Stage 1 (Event-wise Lists tab): Submits First through Seventh positions for a
 * Group + Gender + Event category so those participants appear in the Result tab.
 * Does NOT mark the Official Result as saved unless already finalized in the Result tab.
 */
export async function submitEventWisePositions(params: {
  level: CompetitionLevel;
  group: AgeGroup;
  gender: Gender;
  eventId: EventId;
  submittedFirstId: string;
  submittedSecondId: string;
  submittedThirdId: string;
  fourthParticipantId: string;
  fifthParticipantId: string;
  sixthParticipantId: string;
  seventhParticipantId: string;
  existingOfficial?: {
    firstParticipantId: string;
    secondParticipantId: string;
    thirdParticipantId: string;
    officialSaved: boolean;
  };
  uid: string;
}): Promise<string> {
  const {
    level,
    group,
    gender,
    eventId,
    submittedFirstId,
    submittedSecondId,
    submittedThirdId,
    fourthParticipantId,
    fifthParticipantId,
    sixthParticipantId,
    seventhParticipantId,
    existingOfficial,
    uid,
  } = params;

  const chosenSubmitted = [
    submittedFirstId,
    submittedSecondId,
    submittedThirdId,
    fourthParticipantId,
    fifthParticipantId,
    sixthParticipantId,
    seventhParticipantId,
  ].filter(Boolean);
  if (new Set(chosenSubmitted).size !== chosenSubmitted.length) {
    throw new Error(
      'The same participant cannot be assigned to more than one position in the same event.',
    );
  }

  const cols = getLevelCollections(level);
  const resultId = `${group}_${gender}_${eventId}`;
  const path = `${cols.resultsCollection}/${resultId}`;

  try {
    await setDoc(doc(db, cols.resultsCollection, resultId), {
      level,
      group,
      gender,
      eventId,
      firstParticipantId: existingOfficial?.firstParticipantId ?? '',
      secondParticipantId: existingOfficial?.secondParticipantId ?? '',
      thirdParticipantId: existingOfficial?.thirdParticipantId ?? '',
      submittedFirstId,
      submittedSecondId,
      submittedThirdId,
      fourthParticipantId,
      fifthParticipantId,
      sixthParticipantId,
      seventhParticipantId,
      officialSaved: existingOfficial?.officialSaved ?? false,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return resultId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Stage 2 (Result Management tab): Saves finalized Official 1st, 2nd, and 3rd positions
 * from the Event-wise submitted First–Seventh shortlist and marks officialSaved = true.
 */
export async function saveOfficialEventResult(params: {
  level: CompetitionLevel;
  group: AgeGroup;
  gender: Gender;
  eventId: EventId;
  firstParticipantId: string;
  secondParticipantId: string;
  thirdParticipantId: string;
  submittedFirstId?: string;
  submittedSecondId?: string;
  submittedThirdId?: string;
  fourthParticipantId?: string;
  fifthParticipantId?: string;
  sixthParticipantId?: string;
  seventhParticipantId?: string;
  uid: string;
}): Promise<string> {
  const {
    level,
    group,
    gender,
    eventId,
    firstParticipantId,
    secondParticipantId,
    thirdParticipantId,
    submittedFirstId = '',
    submittedSecondId = '',
    submittedThirdId = '',
    fourthParticipantId = '',
    fifthParticipantId = '',
    sixthParticipantId = '',
    seventhParticipantId = '',
    uid,
  } = params;

  const chosenOfficial = [firstParticipantId, secondParticipantId, thirdParticipantId].filter(
    Boolean,
  );
  if (new Set(chosenOfficial).size !== chosenOfficial.length) {
    throw new Error(
      'The same participant cannot be assigned to more than one official position in the same event.',
    );
  }

  const chosenSubmitted = [
    submittedFirstId,
    submittedSecondId,
    submittedThirdId,
    fourthParticipantId,
    fifthParticipantId,
    sixthParticipantId,
    seventhParticipantId,
  ].filter(Boolean);
  if (new Set(chosenSubmitted).size !== chosenSubmitted.length) {
    throw new Error(
      'The same participant cannot be assigned to more than one submitted position in the same event.',
    );
  }

  const cols = getLevelCollections(level);
  const resultId = `${group}_${gender}_${eventId}`;
  const path = `${cols.resultsCollection}/${resultId}`;

  try {
    await setDoc(doc(db, cols.resultsCollection, resultId), {
      level,
      group,
      gender,
      eventId,
      firstParticipantId,
      secondParticipantId,
      thirdParticipantId,
      submittedFirstId,
      submittedSecondId,
      submittedThirdId,
      fourthParticipantId,
      fifthParticipantId,
      sixthParticipantId,
      seventhParticipantId,
      officialSaved: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return resultId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
