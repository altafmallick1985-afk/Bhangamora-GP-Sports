import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Hash,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  ALL_GROUPS,
  checkStudentEventRuleConflict,
  getGroupDefinition,
  SPORTS_EVENTS,
} from '../data/events';
import { GP_SCHOOLS } from '../data/schools';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  cleanupOrphanedSubmissionsAndReceipts,
  deleteParticipantAndRescheduleChestNumbers,
  generateSchoolWiseChestNumbers,
  getSchoolOrderIndex,
  planRuleBasedChestReschedule,
  rescheduleChestNumbersByRule,
  saveOfficialEventResult,
  submitEventWisePositions,
  submitSchoolEntriesWithChestNumbers,
  updateParticipantRetainingChestNo,
} from '../lib/chestNumber';
import { downloadCertificatesPdf } from '../lib/certificatePdf';
import {
  DEFAULT_CERTIFICATE_TEMPLATE,
  loadCertificateTemplate,
  saveCertificateTemplate,
  templatesAreEqual,
  type CertificateTemplateConfig,
} from '../lib/certificateTemplate';
import {
  downloadOfficialTablePdf,
  triggerPrintWithPdfFallback,
} from '../lib/printSheetPdf';
import { formatDobDisplay, formatDobInput, isValidDob } from '../lib/dateFormat';
import {
  changeAdminPanelPassword,
  fetchAdminPanelLockStatus,
  lockAdminPanelSession,
} from '../lib/adminPanelLock';
import { AdminPanelPasswordGate } from './AdminPanelPasswordGate';
import { AdminPanelSection } from './AdminPanelSection';
import { CertificateSheet, type CertificateRecordItem } from './CertificateSheet';
import { CertificateTemplateEditor } from './CertificateTemplateEditor';
import type {
  AdminSection,
  AgeGroup,
  AppRoute,
  EventId,
  EventPositionKey,
  EventResultRecord,
  Gender,
  ParticipantRecord,
  SubmissionRecord,
} from '../types/sports';

interface AdminDashboardProps {
  onNavigate: (route: AppRoute) => void;
}

interface ParticipantFormState {
  schoolName: string;
  studentName: string;
  fatherName: string;
  dob: string;
  studentClass: string;
  gender: Gender;
  group: AgeGroup;
  event: EventId;
}

const DEFAULT_FORM_STATE: ParticipantFormState = {
  schoolName: GP_SCHOOLS[0]?.name ?? '',
  studentName: '',
  fatherName: '',
  dob: '',
  studentClass: '',
  gender: 'boys',
  group: 'A',
  event: '75m',
};

type SubmittedPositionField =
  | 'submittedFirstId'
  | 'submittedSecondId'
  | 'submittedThirdId'
  | 'fourthParticipantId'
  | 'fifthParticipantId'
  | 'sixthParticipantId'
  | 'seventhParticipantId';

const POSITION_OPTIONS: {
  value: EventPositionKey;
  label: string;
  field: SubmittedPositionField;
}[] = [
  { value: 'first', label: 'First', field: 'submittedFirstId' },
  { value: 'second', label: 'Second', field: 'submittedSecondId' },
  { value: 'third', label: 'Third', field: 'submittedThirdId' },
  { value: 'fourth', label: 'Fourth', field: 'fourthParticipantId' },
  { value: 'fifth', label: 'Fifth', field: 'fifthParticipantId' },
  { value: 'sixth', label: 'Sixth', field: 'sixthParticipantId' },
  { value: 'seventh', label: 'Seventh', field: 'seventhParticipantId' },
];

type OfficialPositionKey = 'first' | 'second' | 'third';

const OFFICIAL_RESULT_POSITIONS: { value: OfficialPositionKey; label: string }[] = [
  { value: 'first', label: 'First' },
  { value: 'second', label: 'Second' },
  { value: 'third', label: 'Third' },
];

function formatChestNo(chestNo: number): string {
  return chestNo > 0 ? String(chestNo) : 'Pending';
}

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const { t } = useLanguage();
  const {
    user,
    authReady,
    isAdmin,
    adminChecking,
    adminConsoleStatusLoading,
    adminConsoleUnlocked,
    signOutUser,
  } = useAuth();

  const [section, setSection] = useState<'menu' | AdminSection>('menu');

  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [results, setResults] = useState<EventResultRecord[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Directory filters
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | AgeGroup>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all');
  const [eventFilter, setEventFilter] = useState<'all' | EventId>('all');
  const [schoolFilter, setSchoolFilter] = useState('');

  // Event-wise list filters
  const [evListGroup, setEvListGroup] = useState<AgeGroup>('A');
  const [evListGender, setEvListGender] = useState<'all' | Gender>('all');
  const [evListEvent, setEvListEvent] = useState<EventId>('75m');

  // Result selectors & assignments
  const [resGroup, setResGroup] = useState<AgeGroup>('A');
  const [resGender, setResGender] = useState<Gender>('boys');
  const [resEvent, setResEvent] = useState<EventId>('75m');
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');
  const [thirdId, setThirdId] = useState('');
  const [savingResult, setSavingResult] = useState(false);
  const [draftEventPositions, setDraftEventPositions] = useState<
    Record<string, '' | EventPositionKey>
  >({});
  const [submittingEventPositions, setSubmittingEventPositions] = useState(false);

  // Add / Edit / Delete / School-wise Generate modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState<ParticipantFormState>(DEFAULT_FORM_STATE);
  const [savingAdd, setSavingAdd] = useState(false);

  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [generatingTarget, setGeneratingTarget] = useState<string | null>(null);

  const [editingParticipant, setEditingParticipant] = useState<ParticipantRecord | null>(null);
  const [editForm, setEditForm] = useState<ParticipantFormState>(DEFAULT_FORM_STATE);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingParticipant, setDeletingParticipant] = useState<ParticipantRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [reschedulingChestNos, setReschedulingChestNos] = useState(false);
  const autoRescheduleInFlightRef = useRef(false);
  const lastAutoRescheduleSigRef = useRef('');
  const [participantsSynced, setParticipantsSynced] = useState(false);
  const [submissionsSynced, setSubmissionsSynced] = useState(false);
  const orphanCleanupInFlightRef = useRef(false);
  const lastOrphanCleanupSigRef = useRef('');

  // Admin Panel-only Password unlock session (held strictly in React memory, never localStorage)
  const [adminPanelLockToken, setAdminPanelLockToken] = useState<string | null>(null);
  const [adminPanelLockExpiresAt, setAdminPanelLockExpiresAt] = useState<number | null>(null);
  const [adminPanelEnvManaged, setAdminPanelEnvManaged] = useState(false);
  const [lockingAdminPanel, setLockingAdminPanel] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);
  const [showChangePanelPwd, setShowChangePanelPwd] = useState(false);
  const [currentPanelPwd, setCurrentPanelPwd] = useState('');
  const [newPanelPwd, setNewPanelPwd] = useState('');
  const [confirmNewPanelPwd, setConfirmNewPanelPwd] = useState('');
  const [savingPanelPwd, setSavingPanelPwd] = useState(false);

  // Certificate Settings (editable anytime by Admin, saved in Firestore /settings/competition)
  const [certYear, setCertYear] = useState<string>('2026');
  const [certVenue, setCertVenue] = useState<string>('');
  const [certDate, setCertDate] = useState<string>('');
  const [savedCertConfig, setSavedCertConfig] = useState<{
    year: string;
    venue: string;
    date: string;
    exists: boolean;
  }>({ year: '2026', venue: '', date: '', exists: false });
  const [savingCertConfig, setSavingCertConfig] = useState<boolean>(false);
  const [certGroupFilter, setCertGroupFilter] = useState<'all' | AgeGroup>('all');
  const [certGenderFilter, setCertGenderFilter] = useState<'all' | Gender>('all');
  const [certEventFilter, setCertEventFilter] = useState<'all' | EventId>('all');
  const [selectedCertKey, setSelectedCertKey] = useState<string | null>(null);
  const [printCertMode, setPrintCertMode] = useState<'single' | 'all'>('single');
  const certPreviewRef = useRef<HTMLDivElement | null>(null);

  // Editable Certificate Template (saved in Firestore /certificate_templates/default)
  const [certTemplate, setCertTemplate] = useState<CertificateTemplateConfig>({
    ...DEFAULT_CERTIFICATE_TEMPLATE,
  });
  const [savedCertTemplate, setSavedCertTemplate] = useState<CertificateTemplateConfig>({
    ...DEFAULT_CERTIFICATE_TEMPLATE,
  });
  const [showCertTemplateEditor, setShowCertTemplateEditor] = useState<boolean>(false);
  const [savingCertTemplate, setSavingCertTemplate] = useState<boolean>(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintCertMode('single');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  // Re-lock Admin Panel automatically on sign-out or when unlock session expires
  useEffect(() => {
    if (!user || !isAdmin) {
      setAdminPanelLockToken(null);
      setAdminPanelLockExpiresAt(null);
      setShowChangePanelPwd(false);
      return;
    }
    if (!adminPanelLockToken || !adminPanelLockExpiresAt) {
      return;
    }
    const remainingMs = adminPanelLockExpiresAt - Date.now();
    if (remainingMs <= 0) {
      setAdminPanelLockToken(null);
      setAdminPanelLockExpiresAt(null);
      setShowChangePanelPwd(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setAdminPanelLockToken(null);
      setAdminPanelLockExpiresAt(null);
      setShowChangePanelPwd(false);
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [user, isAdmin, adminPanelLockToken, adminPanelLockExpiresAt]);

  // Verify existing in-memory unlock token with server whenever opening Admin Panel
  useEffect(() => {
    if (section !== 'admin-panel' || !adminPanelLockToken || !user || !isAdmin) {
      return;
    }
    let active = true;
    void fetchAdminPanelLockStatus(adminPanelLockToken)
      .then((status) => {
        if (!active) return;
        setAdminPanelEnvManaged(status.envManaged);
        if (!status.unlocked) {
          setAdminPanelLockToken(null);
          setAdminPanelLockExpiresAt(null);
          setShowChangePanelPwd(false);
        } else if (status.expiresAt) {
          setAdminPanelLockExpiresAt(status.expiresAt);
        }
      })
      .catch(() => {
        if (!active) return;
        setAdminPanelLockToken(null);
        setAdminPanelLockExpiresAt(null);
        setShowChangePanelPwd(false);
      });
    return () => {
      active = false;
    };
  }, [section, adminPanelLockToken, user, isAdmin]);

  const handleLockAdminPanel = async () => {
    setLockingAdminPanel(true);
    try {
      await lockAdminPanelSession(adminPanelLockToken);
      setAdminPanelLockToken(null);
      setAdminPanelLockExpiresAt(null);
      setShowChangePanelPwd(false);
      setFeedback({
        tone: 'success',
        text: 'Admin Panel locked. Enter the password to unlock it again.',
      });
    } finally {
      setLockingAdminPanel(false);
    }
  };

  const handleChangeAdminPanelPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPanelLockToken) return;
    if (newPanelPwd.length < 6) {
      setFeedback({ tone: 'error', text: 'New Admin Panel password must be at least 6 characters.' });
      return;
    }
    if (newPanelPwd !== confirmNewPanelPwd) {
      setFeedback({ tone: 'error', text: 'New Password and Confirm Password do not match.' });
      return;
    }
    setSavingPanelPwd(true);
    try {
      await changeAdminPanelPassword({
        panelToken: adminPanelLockToken,
        currentPassword: currentPanelPwd,
        newPassword: newPanelPwd,
        confirmNewPassword: confirmNewPanelPwd,
      });
      setCurrentPanelPwd('');
      setNewPanelPwd('');
      setConfirmNewPanelPwd('');
      setShowChangePanelPwd(false);
      setFeedback({ tone: 'success', text: 'Admin Panel password updated successfully.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update Admin Panel password.',
      });
    } finally {
      setSavingPanelPwd(false);
    }
  };

  const adminPanelUnlocked = Boolean(
    adminPanelLockToken && adminPanelLockExpiresAt && adminPanelLockExpiresAt > Date.now(),
  );

  // Selected school in School Entries tab
  const [selectedEntrySchool, setSelectedEntrySchool] = useState<string>('');

  // Guard: redirect unauthorized or signed-out visitors to Admin Login
  useEffect(() => {
    if (signingOutRef.current) {
      return;
    }
    if (authReady && !adminChecking && !adminConsoleStatusLoading && !adminConsoleUnlocked) {
      onNavigate('admin-login');
    }
  }, [authReady, adminChecking, adminConsoleStatusLoading, adminConsoleUnlocked, onNavigate]);

  // Sync event-wise event dropdown when group changes
  useEffect(() => {
    const def = getGroupDefinition(evListGroup);
    if (!def.events.includes(evListEvent)) {
      setEvListEvent(def.events[0]);
    }
  }, [evListGroup, evListEvent]);

  // Sync result event dropdown when result group changes
  useEffect(() => {
    const def = getGroupDefinition(resGroup);
    if (!def.events.includes(resEvent)) {
      setResEvent(def.events[0]);
    }
  }, [resGroup, resEvent]);

  const mapParticipantDocs = useCallback((docs: QueryDocumentSnapshot[]): ParticipantRecord[] => {
    return docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          level: 'gp' as const,
          submissionId: String(data.submissionId ?? ''),
          submittedByUid: String(data.submittedByUid ?? ''),
          chestNo: Number(data.chestNo ?? 0),
          studentKey: String(data.studentKey ?? ''),
          studentName: String(data.studentName ?? ''),
          fatherName: String(data.fatherName ?? ''),
          dob: formatDobDisplay(String(data.dob ?? '')),
          studentClass: String(data.studentClass ?? ''),
          schoolName: String(data.schoolName ?? ''),
          udiseCode: String(data.udiseCode ?? ''),
          group: (data.group as AgeGroup) ?? 'A',
          gender: (data.gender as Gender) ?? 'boys',
          events: Array.isArray(data.events) ? (data.events as EventId[]) : [],
        };
      })
      .sort((a, b) => {
        const aAssigned = a.chestNo > 0;
        const bAssigned = b.chestNo > 0;
        if (aAssigned && bAssigned) {
          if (a.chestNo !== b.chestNo) return a.chestNo - b.chestNo;
          return a.studentName.localeCompare(b.studentName);
        }
        if (aAssigned !== bAssigned) return aAssigned ? -1 : 1;
        const schoolCmp = getSchoolOrderIndex(a.schoolName) - getSchoolOrderIndex(b.schoolName);
        if (schoolCmp !== 0) return schoolCmp;
        if (a.group !== b.group) return a.group.localeCompare(b.group);
        if (a.gender !== b.gender) return a.gender.localeCompare(b.gender);
        return a.studentName.localeCompare(b.studentName);
      });
  }, []);

  const mapSubmissionDocs = useCallback((docs: QueryDocumentSnapshot[]): SubmissionRecord[] => {
    return docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        level: 'gp',
        submittedByUid: String(data.submittedByUid ?? ''),
        unitName: String(data.unitName ?? ''),
        udiseCode: String(data.udiseCode ?? ''),
        participantCount: Number(data.participantCount ?? 0),
        status: (data.status as SubmissionRecord['status']) ?? 'submitted',
      };
    });
  }, []);

  const mapResultDocs = useCallback((docs: QueryDocumentSnapshot[]): EventResultRecord[] => {
    return docs.map((docSnap) => {
      const data = docSnap.data();
      const legacyFirst = String(data.firstParticipantId ?? '');
      const legacySecond = String(data.secondParticipantId ?? '');
      const legacyThird = String(data.thirdParticipantId ?? '');
      const hasExplicitOfficialFlag = typeof data.officialSaved === 'boolean';
      return {
        id: docSnap.id,
        level: 'gp',
        group: (data.group as AgeGroup) ?? 'A',
        gender: (data.gender as Gender) ?? 'boys',
        eventId: (data.eventId as EventId) ?? '75m',
        firstParticipantId: legacyFirst,
        secondParticipantId: legacySecond,
        thirdParticipantId: legacyThird,
        submittedFirstId:
          data.submittedFirstId !== undefined ? String(data.submittedFirstId ?? '') : legacyFirst,
        submittedSecondId:
          data.submittedSecondId !== undefined
            ? String(data.submittedSecondId ?? '')
            : legacySecond,
        submittedThirdId:
          data.submittedThirdId !== undefined ? String(data.submittedThirdId ?? '') : legacyThird,
        fourthParticipantId: String(data.fourthParticipantId ?? ''),
        fifthParticipantId: String(data.fifthParticipantId ?? ''),
        sixthParticipantId: String(data.sixthParticipantId ?? ''),
        seventhParticipantId: String(data.seventhParticipantId ?? ''),
        officialSaved: hasExplicitOfficialFlag
          ? Boolean(data.officialSaved)
          : Boolean(legacyFirst || legacySecond || legacyThird),
        updatedByUid: String(data.updatedByUid ?? ''),
      };
    });
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!authReady || adminChecking || !user || !isAdmin) {
      return;
    }

    const partPath = 'gp_participants';
    const subPath = 'gp_submissions';
    const resPath = 'gp_results';

    setLoadingData(true);
    try {
      const [partSnap, subSnap, resSnap, settingsSnap, loadedTemplate] = await Promise.all([
        getDocs(query(collection(db, partPath), limit(1000))),
        getDocs(query(collection(db, subPath), limit(200))),
        getDocs(query(collection(db, resPath), limit(200))),
        getDoc(doc(db, 'settings', 'competition')),
        loadCertificateTemplate(),
      ]);

      setParticipants(mapParticipantDocs(partSnap.docs));
      setSubmissions(mapSubmissionDocs(subSnap.docs));
      setResults(mapResultDocs(resSnap.docs));
      setParticipantsSynced(true);
      setSubmissionsSynced(true);
      setCertTemplate(loadedTemplate);
      setSavedCertTemplate(loadedTemplate);

      if (settingsSnap.exists()) {
        const cfg = settingsSnap.data();
        const loadedYear = String(cfg.seasonYear ?? '2026').trim() || '2026';
        const loadedVenue = String(cfg.certificateVenue ?? '').trim();
        const loadedDate = String(cfg.certificateDate ?? '').trim();
        setCertYear(loadedYear);
        setCertVenue(loadedVenue);
        setCertDate(loadedDate);
        setSavedCertConfig({
          year: loadedYear,
          venue: loadedVenue,
          date: loadedDate,
          exists: true,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, partPath);
    } finally {
      setLoadingData(false);
    }
  }, [authReady, adminChecking, user, isAdmin, mapParticipantDocs, mapSubmissionDocs, mapResultDocs]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  // Real-time listeners so any school submission or update immediately syncs into the Admin Console
  useEffect(() => {
    if (!authReady || adminChecking || !user || !isAdmin) {
      setParticipantsSynced(false);
      setSubmissionsSynced(false);
      return;
    }

    const unsubParticipants = onSnapshot(
      query(collection(db, 'gp_participants'), limit(1000)),
      (snap) => {
        setParticipants(mapParticipantDocs(snap.docs));
        setParticipantsSynced(true);
        setLoadingData(false);
      },
      (error) => {
        console.error('Real-time participants listener error:', error);
      },
    );

    const unsubSubmissions = onSnapshot(
      query(collection(db, 'gp_submissions'), limit(200)),
      (snap) => {
        setSubmissions(mapSubmissionDocs(snap.docs));
        setSubmissionsSynced(true);
      },
      (error) => {
        console.error('Real-time submissions listener error:', error);
      },
    );

    const unsubResults = onSnapshot(
      query(collection(db, 'gp_results'), limit(200)),
      (snap) => {
        setResults(mapResultDocs(snap.docs));
      },
      (error) => {
        console.error('Real-time results listener error:', error);
      },
    );

    return () => {
      unsubParticipants();
      unsubSubmissions();
      unsubResults();
    };
  }, [authReady, adminChecking, user, isAdmin, mapParticipantDocs, mapSubmissionDocs, mapResultDocs]);

  // Automatic rule-based Chest Number rescheduler:
  // Whenever a school (or Admin) updates, adds, or removes entries in already-numbered schools,
  // automatically reschedule Chest Numbers strictly school-by-school (SL 01->17, same student = same Chest No., zero gaps).
  useEffect(() => {
    if (
      !authReady ||
      adminChecking ||
      !user ||
      !isAdmin ||
      loadingData ||
      savingAdd ||
      savingEdit ||
      deletingBusy ||
      Boolean(generatingTarget) ||
      autoRescheduleInFlightRef.current
    ) {
      return;
    }

    const plan = planRuleBasedChestReschedule(participants, { includeAllSchools: false });
    if (!plan.needsReschedule) {
      return;
    }

    const signature = participants
      .map(
        (p) =>
          `${p.id}:${p.chestNo}:${p.studentKey}:${p.studentName}:${p.fatherName}:${p.schoolName}:${p.group}:${p.gender}`,
      )
      .join('|');

    if (signature === lastAutoRescheduleSigRef.current) {
      return;
    }

    autoRescheduleInFlightRef.current = true;
    lastAutoRescheduleSigRef.current = signature;
    setReschedulingChestNos(true);

    void rescheduleChestNumbersByRule({
      level: 'gp',
      participants,
      uid: user.uid,
      includeAllSchools: false,
    })
      .then((res) => {
        if (res.updatedEntriesCount > 0) {
          setFeedback({
            tone: 'success',
            text: `Chest Numbers automatically rescheduled according to school-wise rules (1–${res.uniqueStudentsCount}, ${res.updatedEntriesCount} entr${res.updatedEntriesCount === 1 ? 'y' : 'ies'} updated).`,
          });
        }
      })
      .catch((err) => {
        console.error('Automatic Chest Number reschedule error:', err);
      })
      .finally(() => {
        autoRescheduleInFlightRef.current = false;
        setReschedulingChestNos(false);
      });
  }, [
    authReady,
    adminChecking,
    user,
    isAdmin,
    loadingData,
    savingAdd,
    savingEdit,
    deletingBusy,
    generatingTarget,
    participants,
  ]);

  // Automatically remove orphaned submission records in Firestore when all of their
  // participant entries have been deleted (so submission count resets cleanly to 0).
  useEffect(() => {
    if (
      !authReady ||
      adminChecking ||
      !user ||
      !isAdmin ||
      loadingData ||
      !participantsSynced ||
      !submissionsSynced ||
      savingAdd ||
      savingEdit ||
      deletingBusy ||
      Boolean(generatingTarget) ||
      orphanCleanupInFlightRef.current ||
      submissions.length === 0
    ) {
      return;
    }

    const activeSubmissionIds = new Set(
      participants.map((p) => p.submissionId.trim()).filter(Boolean),
    );
    const orphanedIds = submissions
      .filter((s) => participants.length === 0 || !activeSubmissionIds.has(s.id))
      .map((s) => s.id)
      .sort();

    if (orphanedIds.length === 0) {
      return;
    }

    const signature = `${participants.length}|${orphanedIds.join(',')}`;
    if (signature === lastOrphanCleanupSigRef.current) {
      return;
    }

    orphanCleanupInFlightRef.current = true;
    lastOrphanCleanupSigRef.current = signature;

    void cleanupOrphanedSubmissionsAndReceipts({
      level: 'gp',
      remainingParticipants: participants,
    })
      .catch((err) => {
        console.error('Automatic orphaned submission cleanup error:', err);
      })
      .finally(() => {
        orphanCleanupInFlightRef.current = false;
      });
  }, [
    authReady,
    adminChecking,
    user,
    isAdmin,
    loadingData,
    participantsSynced,
    submissionsSynced,
    savingAdd,
    savingEdit,
    deletingBusy,
    generatingTarget,
    participants,
    submissions,
  ]);

  const handleManualRescheduleChestNumbers = async () => {
    if (!user || reschedulingChestNos) return;
    setFeedback(null);
    const hasAnyAssigned = participants.some((p) => p.chestNo > 0);
    if (!hasAnyAssigned && participants.length === 0) {
      setFeedback({
        tone: 'error',
        text: 'No participants available to reschedule Chest Numbers.',
      });
      return;
    }

    setReschedulingChestNos(true);
    autoRescheduleInFlightRef.current = true;
    try {
      const res = await rescheduleChestNumbersByRule({
        level: 'gp',
        participants,
        uid: user.uid,
        includeAllSchools: !hasAnyAssigned,
      });
      if (res.updatedEntriesCount === 0) {
        setFeedback({
          tone: 'success',
          text: `All Chest Numbers (1–${res.uniqueStudentsCount}) are already in exact school-wise consecutive order.`,
        });
      } else {
        setFeedback({
          tone: 'success',
          text: `Rescheduled Chest Numbers according to school-wise rules (1–${res.uniqueStudentsCount}, ${res.updatedEntriesCount} entr${res.updatedEntriesCount === 1 ? 'y' : 'ies'} updated).`,
        });
      }
    } catch (error) {
      setFeedback({
        tone: 'error',
        text:
          error instanceof Error ? error.message : 'Failed to reschedule Chest Numbers.',
      });
    } finally {
      autoRescheduleInFlightRef.current = false;
      setReschedulingChestNos(false);
    }
  };

  // Sync 1st/2nd/3rd official result dropdowns when selection or saved results change
  useEffect(() => {
    const existing = results.find(
      (r) => r.group === resGroup && r.gender === resGender && r.eventId === resEvent,
    );
    if (existing?.officialSaved) {
      setFirstId(existing.firstParticipantId);
      setSecondId(existing.secondParticipantId);
      setThirdId(existing.thirdParticipantId);
    } else {
      setFirstId('');
      setSecondId('');
      setThirdId('');
    }
  }, [results, resGroup, resGender, resEvent]);

  const participantById = useMemo(() => {
    const map = new Map<string, ParticipantRecord>();
    for (const p of participants) {
      map.set(p.id, p);
    }
    return map;
  }, [participants]);

  const stats = useMemo(() => {
    const totalParticipants = participants.length;
    const totalBoys = participants.filter((p) => p.gender === 'boys').length;
    const totalGirls = participants.filter((p) => p.gender === 'girls').length;
    const activeSubmissionIds = new Set(
      participants.map((p) => p.submissionId.trim()).filter(Boolean),
    );
    const totalSubmissions =
      totalParticipants === 0
        ? 0
        : submissions.filter((s) => activeSubmissionIds.has(s.id)).length;

    const groupCounts: Record<AgeGroup, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    const eventCounts: Record<EventId, number> = {
      '50m': 0,
      '75m': 0,
      '100m': 0,
      '200m': 0,
      shuttle_race: 0,
      long_jump: 0,
      high_jump: 0,
      ball_throwing: 0,
      yoga: 0,
      gymnastics: 0,
    };
    const schoolMap = new Map<
      string,
      { count: number; minChest: number | null; maxChest: number | null; pendingCount: number }
    >();

    for (const p of participants) {
      if (groupCounts[p.group] !== undefined) {
        groupCounts[p.group] += 1;
      }
      for (const evId of p.events) {
        if (eventCounts[evId] !== undefined) {
          eventCounts[evId] += 1;
        }
      }
      if (p.schoolName.trim()) {
        const key = p.schoolName.trim();
        const prev = schoolMap.get(key) ?? {
          count: 0,
          minChest: null,
          maxChest: null,
          pendingCount: 0,
        };
        prev.count += 1;
        if (p.chestNo > 0) {
          prev.minChest = prev.minChest === null ? p.chestNo : Math.min(prev.minChest, p.chestNo);
          prev.maxChest = prev.maxChest === null ? p.chestNo : Math.max(prev.maxChest, p.chestNo);
        } else {
          prev.pendingCount += 1;
        }
        schoolMap.set(key, prev);
      }
    }

    const schoolCounts = GP_SCHOOLS.map((school) => {
      const info = schoolMap.get(school.name);
      return {
        sl: school.sl,
        schoolName: school.name,
        udiseCode: school.udiseCode,
        count: info?.count ?? 0,
        minChest: info?.minChest ?? null,
        maxChest: info?.maxChest ?? null,
        pendingCount: info?.pendingCount ?? 0,
      };
    });

    return {
      totalParticipants,
      totalBoys,
      totalGirls,
      totalSubmissions,
      groupCounts,
      eventCounts,
      schoolCounts,
    };
  }, [participants, submissions]);

  const pendingParticipants = useMemo(
    () => participants.filter((p) => p.chestNo === 0),
    [participants],
  );

  const pendingBySchool = useMemo(() => {
    const map = new Map<
      string,
      { schoolName: string; sl: number; entryCount: number; uniqueKeys: Set<string> }
    >();
    for (const p of pendingParticipants) {
      const existing = map.get(p.schoolName) ?? {
        schoolName: p.schoolName,
        sl: getSchoolOrderIndex(p.schoolName),
        entryCount: 0,
        uniqueKeys: new Set<string>(),
      };
      existing.entryCount += 1;
      existing.uniqueKeys.add(p.studentKey);
      map.set(p.schoolName, existing);
    }
    return Array.from(map.values())
      .map((item) => ({
        schoolName: item.schoolName,
        sl: item.sl,
        entryCount: item.entryCount,
        uniqueStudents: item.uniqueKeys.size,
      }))
      .sort((a, b) => (a.sl !== b.sl ? a.sl - b.sl : a.schoolName.localeCompare(b.schoolName)));
  }, [pendingParticipants]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sq = schoolFilter.trim().toLowerCase();
    return participants.filter((p) => {
      if (groupFilter !== 'all' && p.group !== groupFilter) return false;
      if (genderFilter !== 'all' && p.gender !== genderFilter) return false;
      if (eventFilter !== 'all' && !p.events.includes(eventFilter)) return false;
      if (q) {
        const matchesName = p.studentName.toLowerCase().includes(q);
        const matchesFather = p.fatherName.toLowerCase().includes(q);
        const matchesChest = String(p.chestNo).includes(q);
        if (!matchesName && !matchesFather && !matchesChest) return false;
      }
      if (sq && !p.schoolName.toLowerCase().includes(sq)) return false;
      return true;
    });
  }, [participants, searchQuery, groupFilter, genderFilter, eventFilter, schoolFilter]);

  const eventWiseParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (p.group !== evListGroup) return false;
      if (evListGender !== 'all' && p.gender !== evListGender) return false;
      if (!p.events.includes(evListEvent)) return false;
      return true;
    });
  }, [participants, evListGroup, evListGender, evListEvent]);

  // Sync draft First-to-Seventh dropdowns in Event-wise List from saved Firestore submissions
  useEffect(() => {
    const nextDraft: Record<string, '' | EventPositionKey> = {};
    for (const p of eventWiseParticipants) {
      const rec = results.find(
        (r) => r.group === p.group && r.gender === p.gender && r.eventId === evListEvent,
      );
      let foundPos: '' | EventPositionKey = '';
      if (rec) {
        for (const opt of POSITION_OPTIONS) {
          if (rec[opt.field] === p.id) {
            foundPos = opt.value;
            break;
          }
        }
      }
      nextDraft[p.id] = foundPos;
    }
    setDraftEventPositions(nextDraft);
  }, [eventWiseParticipants, results, evListEvent]);

  const hasUnsavedEventPositions = useMemo(() => {
    for (const p of eventWiseParticipants) {
      const rec = results.find(
        (r) => r.group === p.group && r.gender === p.gender && r.eventId === evListEvent,
      );
      let savedPos: '' | EventPositionKey = '';
      if (rec) {
        for (const opt of POSITION_OPTIONS) {
          if (rec[opt.field] === p.id) {
            savedPos = opt.value;
            break;
          }
        }
      }
      if ((draftEventPositions[p.id] ?? '') !== savedPos) {
        return true;
      }
    }
    return false;
  }, [eventWiseParticipants, results, evListEvent, draftEventPositions]);

  // Submitted First-to-Seventh list for the currently selected Result tab category
  const activeSubmittedResultRecord = useMemo(() => {
    return results.find(
      (r) => r.group === resGroup && r.gender === resGender && r.eventId === resEvent,
    );
  }, [results, resGroup, resGender, resEvent]);

  const submittedResultCandidates = useMemo(() => {
    if (!activeSubmittedResultRecord) return [];
    const list: {
      positionKey: EventPositionKey;
      positionLabel: string;
      participant: ParticipantRecord;
    }[] = [];
    for (const opt of POSITION_OPTIONS) {
      const pid = activeSubmittedResultRecord[opt.field];
      if (!pid) continue;
      const p = participantById.get(pid);
      if (!p) continue;
      list.push({
        positionKey: opt.value,
        positionLabel: opt.label,
        participant: p,
      });
    }
    return list;
  }, [activeSubmittedResultRecord, participantById]);

  const submittedEventSummaries = useMemo(() => {
    return results
      .map((rec) => {
        const count = POSITION_OPTIONS.reduce((acc, opt) => {
          const pid = rec[opt.field];
          return pid && participantById.has(pid) ? acc + 1 : acc;
        }, 0);
        return { rec, count };
      })
      .filter((item) => item.count > 0)
      .sort((a, b) => {
        if (a.rec.officialSaved !== b.rec.officialSaved) {
          return a.rec.officialSaved ? 1 : -1;
        }
        if (a.rec.group !== b.rec.group) return a.rec.group.localeCompare(b.rec.group);
        if (a.rec.gender !== b.rec.gender) return a.rec.gender.localeCompare(b.rec.gender);
        return a.rec.eventId.localeCompare(b.rec.eventId);
      });
  }, [results, participantById]);

  const certificateRecords = useMemo<CertificateRecordItem[]>(() => {
    const rows: CertificateRecordItem[] = [];

    for (const res of results) {
      if (!res.officialSaved) continue;
      const slots: { id: string; position: '1st' | '2nd' | '3rd' }[] = [
        { id: res.firstParticipantId, position: '1st' },
        { id: res.secondParticipantId, position: '2nd' },
        { id: res.thirdParticipantId, position: '3rd' },
      ];
      for (const slot of slots) {
        if (!slot.id) continue;
        const p = participantById.get(slot.id);
        if (!p) continue;
        rows.push({
          key: `${res.id}_${slot.position}`,
          chestNo: p.chestNo,
          studentName: p.studentName,
          fatherName: p.fatherName,
          studentClass: p.studentClass,
          schoolName: p.schoolName,
          udiseCode: p.udiseCode,
          group: res.group,
          gender: res.gender,
          eventId: res.eventId,
          position: slot.position,
        });
      }
    }

    return rows.sort((a, b) => {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
      if (a.gender !== b.gender) return a.gender.localeCompare(b.gender);
      if (a.eventId !== b.eventId) return a.eventId.localeCompare(b.eventId);
      return a.position.localeCompare(b.position);
    });
  }, [results, participantById]);

  const filteredCertificateRecords = useMemo<CertificateRecordItem[]>(() => {
    return certificateRecords.filter((row) => {
      if (certGroupFilter !== 'all' && row.group !== certGroupFilter) return false;
      if (certGenderFilter !== 'all' && row.gender !== certGenderFilter) return false;
      if (certEventFilter !== 'all' && row.eventId !== certEventFilter) return false;
      return true;
    });
  }, [certificateRecords, certGroupFilter, certGenderFilter, certEventFilter]);

  const officialSavedEventSummaries = useMemo(() => {
    const grouped = new Map<
      string,
      { group: AgeGroup; gender: Gender; eventId: EventId; count: number }
    >();
    for (const row of certificateRecords) {
      const k = `${row.group}_${row.gender}_${row.eventId}`;
      const existing = grouped.get(k);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(k, {
          group: row.group,
          gender: row.gender,
          eventId: row.eventId,
          count: 1,
        });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => {
      if (a.group !== b.group) return a.group.localeCompare(b.group);
      if (a.gender !== b.gender) return a.gender.localeCompare(b.gender);
      return a.eventId.localeCompare(b.eventId);
    });
  }, [certificateRecords]);

  const activeCertificateRecord = useMemo<CertificateRecordItem | null>(() => {
    if (filteredCertificateRecords.length === 0) {
      return null;
    }
    if (selectedCertKey) {
      return (
        filteredCertificateRecords.find((r) => r.key === selectedCertKey) ??
        filteredCertificateRecords[0]
      );
    }
    return filteredCertificateRecords[0];
  }, [filteredCertificateRecords, selectedCertKey]);

  const handleDownloadCertificatesPdf = (mode: 'single' | 'all') => {
    const recordsToExport =
      mode === 'single'
        ? activeCertificateRecord
          ? [activeCertificateRecord]
          : []
        : filteredCertificateRecords;

    if (recordsToExport.length === 0) {
      setFeedback({
        tone: 'error',
        text: 'No saved winners available to export. Save official 1st/2nd/3rd results first.',
      });
      return;
    }

    try {
      downloadCertificatesPdf(recordsToExport, {
        venue: certVenue,
        eventDate: certDate,
        year: certYear.trim() || '2026',
        template: certTemplate,
      });
      setFeedback({
        tone: 'success',
        text:
          recordsToExport.length === 1
            ? `Downloaded Landscape A4 PDF certificate for ${recordsToExport[0].studentName}.`
            : `Downloaded Landscape A4 PDF with ${recordsToExport.length} Final Certificates.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof Error
            ? `Could not generate certificate PDF: ${err.message}`
            : 'Could not generate certificate PDF.',
      });
    }
  };

  const triggerCertificatePrint = (mode: 'single' | 'all') => {
    const targetRecords =
      mode === 'single'
        ? activeCertificateRecord
          ? [activeCertificateRecord]
          : []
        : filteredCertificateRecords;

    if (targetRecords.length === 0) {
      setFeedback({
        tone: 'error',
        text: 'No saved winners available to print. Save official 1st/2nd/3rd results first.',
      });
      return;
    }

    flushSync(() => {
      setPrintCertMode(mode);
    });

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    const startedAt = Date.now();
    try {
      window.print();
    } catch {
      beforePrintFired = false;
    } finally {
      window.removeEventListener('beforeprint', onBeforePrint);
    }

    const elapsedMs = Date.now() - startedAt;
    if (!beforePrintFired && elapsedMs < 120) {
      // Embedded preview iframes often silently block window.print(); automatically download the ready-to-print Landscape A4 PDF
      try {
        downloadCertificatesPdf(targetRecords, {
          venue: certVenue,
          eventDate: certDate,
          year: certYear.trim() || '2026',
          template: certTemplate,
        });
        setFeedback({
          tone: 'success',
          text: 'Direct browser print is restricted inside this embedded preview, so your print-ready Landscape A4 PDF has been downloaded automatically. Open the PDF (or open the app in a new browser tab) to print.',
        });
      } catch {
        setFeedback({
          tone: 'error',
          text: 'Direct print was blocked by the browser preview. Please use the Download PDF button or open the app in a full browser tab.',
        });
      }
    }
  };

  const handleExportParticipantsPdf = () => {
    if (filteredParticipants.length === 0) {
      setFeedback({ tone: 'error', text: 'No participants available to print or export.' });
      return;
    }
    const filterParts: string[] = [];
    if (schoolFilter) filterParts.push(schoolFilter);
    if (groupFilter !== 'all') filterParts.push(`Group ${groupFilter}`);
    if (genderFilter !== 'all') filterParts.push(genderFilter === 'boys' ? 'Boys' : 'Girls');
    if (eventFilter !== 'all') filterParts.push(SPORTS_EVENTS[eventFilter]?.nameEn ?? eventFilter);
    const subtitle = filterParts.length > 0 ? filterParts.join(' · ') : 'All Schools & Events';

    downloadOfficialTablePdf({
      brandTitle: t.brandName,
      sheetTitle: 'Participants Directory List',
      subtitle,
      columns: [
        { label: 'SL', width: 10, align: 'center' },
        { label: 'CHEST NO.', width: 18, align: 'center', bold: true },
        { label: "PARTICIPANT'S NAME", width: 42, bold: true },
        { label: "FATHER'S NAME", width: 40 },
        { label: 'D.O.B', width: 22, align: 'center' },
        { label: 'CLASS', width: 13, align: 'center' },
        { label: 'BOYS/GIRLS', width: 19, align: 'center' },
        { label: 'GRP', width: 11, align: 'center' },
        { label: 'EVENT', width: 32 },
        { label: 'SCHOOL NAME', width: 45 },
        { label: 'U-DISE CODE', width: 25, align: 'center' },
      ],
      rows: filteredParticipants.map((p, idx) => [
        String(idx + 1),
        formatChestNo(p.chestNo),
        p.studentName,
        p.fatherName || '—',
        p.dob || '—',
        p.studentClass || '—',
        p.gender === 'boys' ? 'Boys' : 'Girls',
        p.group,
        p.events.map((evId) => SPORTS_EVENTS[evId]?.nameEn ?? evId).join(', '),
        p.schoolName,
        p.udiseCode || '—',
      ]),
      leftSignature: 'Prepared By / Teacher-in-Charge',
      rightSignature: 'Convener / Secretary Signature',
      fileName: 'Participants_List_GP_Sports.pdf',
    });
  };

  const handlePrintParticipantsList = () => {
    if (filteredParticipants.length === 0) {
      setFeedback({ tone: 'error', text: 'No participants available to print.' });
      return;
    }
    const outcome = triggerPrintWithPdfFallback(handleExportParticipantsPdf);
    if (outcome === 'pdf_fallback') {
      setFeedback({
        tone: 'success',
        text: 'Direct print is restricted in this embedded preview, so the print-ready Participants List PDF was downloaded automatically.',
      });
    }
  };

  const handleExportEventWisePdf = () => {
    if (eventWiseParticipants.length === 0) {
      setFeedback({ tone: 'error', text: 'No participants in this event to print or export.' });
      return;
    }
    const genderLabel =
      evListGender === 'all' ? 'Boys & Girls' : evListGender === 'boys' ? 'Boys' : 'Girls';
    const eventName = SPORTS_EVENTS[evListEvent]?.nameEn ?? evListEvent;
    downloadOfficialTablePdf({
      brandTitle: t.brandName,
      sheetTitle: 'Event-wise Student List',
      subtitle: `${getGroupDefinition(evListGroup).labelEn} · ${genderLabel} · ${eventName}`,
      columns: [
        { label: 'SL NO', width: 12, align: 'center' },
        { label: 'CHEST NO.', width: 22, align: 'center', bold: true },
        { label: "PARTICIPANT'S NAME", width: 52, bold: true },
        { label: "FATHER'S NAME", width: 50 },
        { label: 'CLASS', width: 16, align: 'center' },
        { label: 'BOYS/GIRLS', width: 22, align: 'center' },
        { label: 'SCHOOL NAME', width: 65 },
        { label: 'POSITION', width: 38, align: 'center', bold: true },
      ],
      rows: eventWiseParticipants.map((p, idx) => {
        const pos = draftEventPositions[p.id] ?? '';
        const posLabel = POSITION_OPTIONS.find((opt) => opt.value === pos)?.label ?? '';
        return [
          String(idx + 1),
          formatChestNo(p.chestNo),
          p.studentName,
          p.fatherName || '—',
          p.studentClass || '—',
          p.gender === 'boys' ? 'Boys' : 'Girls',
          p.schoolName,
          posLabel,
        ];
      }),
      leftSignature: 'Event Judge / Official Signature',
      rightSignature: 'Convener / Secretary Signature',
      fileName: `Event_List_Group_${evListGroup}_${evListGender}_${evListEvent}.pdf`,
    });
  };

  const handlePrintEventWiseList = () => {
    if (eventWiseParticipants.length === 0) {
      setFeedback({ tone: 'error', text: 'No participants in this event to print.' });
      return;
    }
    const outcome = triggerPrintWithPdfFallback(handleExportEventWisePdf);
    if (outcome === 'pdf_fallback') {
      setFeedback({
        tone: 'success',
        text: 'Direct print is restricted in this embedded preview, so the print-ready Event-wise List PDF was downloaded automatically.',
      });
    }
  };

  const handleExportSchoolEntriesPdf = () => {
    if (schoolEntriesParticipants.length === 0) {
      setFeedback({ tone: 'error', text: 'No school entries available to print or export.' });
      return;
    }
    const schoolObj = GP_SCHOOLS.find((s) => s.name === selectedEntrySchool);
    const subtitle = selectedEntrySchool
      ? `${selectedEntrySchool} (U-DISE: ${schoolObj?.udiseCode ?? '—'})`
      : 'All Primary Schools (17 Schools)';
    downloadOfficialTablePdf({
      brandTitle: t.brandName,
      sheetTitle: 'School Entries List',
      subtitle,
      columns: [
        { label: 'SL NO', width: 11, align: 'center' },
        { label: 'CHEST NO.', width: 20, align: 'center', bold: true },
        { label: "PARTICIPANT'S NAME", width: 46, bold: true },
        { label: "FATHER'S NAME", width: 44 },
        { label: 'GRP', width: 12, align: 'center' },
        { label: 'BOYS/GIRLS', width: 20, align: 'center' },
        { label: 'EVENT', width: 34 },
        { label: 'SCHOOL NAME', width: 60 },
        { label: 'U-DISE CODE', width: 30, align: 'center' },
      ],
      rows: schoolEntriesParticipants.map((p, idx) => [
        String(idx + 1),
        formatChestNo(p.chestNo),
        p.studentName,
        p.fatherName || '—',
        p.group,
        p.gender === 'boys' ? 'Boys' : 'Girls',
        p.events.map((evId) => SPORTS_EVENTS[evId]?.nameEn ?? evId).join(', '),
        p.schoolName,
        p.udiseCode || '—',
      ]),
      leftSignature: 'Head Teacher / School In-Charge',
      rightSignature: 'Convener / Secretary Signature',
      fileName: selectedEntrySchool
        ? `School_Entries_${schoolObj?.udiseCode ?? 'school'}.pdf`
        : 'All_School_Entries_GP_Sports.pdf',
    });
  };

  const handlePrintSchoolEntries = () => {
    if (schoolEntriesParticipants.length === 0) {
      setFeedback({ tone: 'error', text: 'No school entries available to print.' });
      return;
    }
    const outcome = triggerPrintWithPdfFallback(handleExportSchoolEntriesPdf);
    if (outcome === 'pdf_fallback') {
      setFeedback({
        tone: 'success',
        text: 'Direct print is restricted in this embedded preview, so the print-ready School Entries PDF was downloaded automatically.',
      });
    }
  };

  const handleExportResultSheetPdf = () => {
    if (certificateRecords.length === 0) {
      setFeedback({ tone: 'error', text: 'No official results saved yet to print or export.' });
      return;
    }
    downloadOfficialTablePdf({
      brandTitle: t.brandName,
      sheetTitle: 'Official Result Sheet',
      subtitle: `Primary School Sports ${certYear.trim() || '2026'} · Official 1st, 2nd & 3rd Position Holders`,
      columns: [
        { label: 'SL NO', width: 12, align: 'center' },
        { label: 'CHEST NO.', width: 22, align: 'center', bold: true },
        { label: "PARTICIPANT'S NAME", width: 48, bold: true },
        { label: "FATHER'S NAME", width: 46 },
        { label: 'SCHOOL NAME', width: 58 },
        { label: 'GRP', width: 13, align: 'center' },
        { label: 'BOYS/GIRLS', width: 22, align: 'center' },
        { label: 'EVENT', width: 34 },
        { label: 'POSITION', width: 22, align: 'center', bold: true },
      ],
      rows: certificateRecords.map((row, idx) => [
        String(idx + 1),
        formatChestNo(row.chestNo),
        row.studentName,
        row.fatherName || '—',
        row.schoolName,
        row.group,
        row.gender === 'boys' ? 'Boys' : 'Girls',
        SPORTS_EVENTS[row.eventId]?.nameEn ?? row.eventId,
        row.position,
      ]),
      leftSignature: 'Result Committee / Judge Signature',
      rightSignature: 'Convener / Secretary Signature',
      fileName: `Official_Result_Sheet_${certYear.trim() || '2026'}.pdf`,
    });
  };

  const handlePrintResultSheet = () => {
    if (certificateRecords.length === 0) {
      setFeedback({ tone: 'error', text: 'No official results saved yet to print.' });
      return;
    }
    const outcome = triggerPrintWithPdfFallback(handleExportResultSheetPdf);
    if (outcome === 'pdf_fallback') {
      setFeedback({
        tone: 'success',
        text: 'Direct print is restricted in this embedded preview, so the print-ready Official Result Sheet PDF was downloaded automatically.',
      });
    }
  };

  const hasUnsavedCertConfig =
    !savedCertConfig.exists ||
    certYear.trim() !== savedCertConfig.year ||
    certVenue.trim() !== savedCertConfig.venue ||
    certDate.trim() !== savedCertConfig.date;

  const hasUnsavedCertTemplate = !templatesAreEqual(certTemplate, savedCertTemplate);

  const handleSaveCertificateTemplate = async () => {
    if (!user) return;
    setFeedback(null);
    if (!certTemplate.organizationTitle.trim() || !certTemplate.competitionTitle.trim()) {
      setFeedback({
        tone: 'error',
        text: 'Organization Title and Competition Title cannot be empty.',
      });
      return;
    }

    setSavingCertTemplate(true);
    try {
      const saved = await saveCertificateTemplate(certTemplate, user.uid);
      setCertTemplate(saved);
      setSavedCertTemplate(saved);
      setFeedback({
        tone: 'success',
        text: 'Certificate template saved! All certificate previews, prints, and PDF downloads will now use your updated template.',
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        text:
          error instanceof Error ? error.message : 'Failed to save Certificate Template settings.',
      });
    } finally {
      setSavingCertTemplate(false);
    }
  };

  const handleResetCertificateTemplate = () => {
    setCertTemplate({ ...DEFAULT_CERTIFICATE_TEMPLATE });
    setFeedback({
      tone: 'success',
      text: 'Official default template loaded into the editor. Click Save Template to apply it permanently.',
    });
  };

  const handleSaveCertificateSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user) return;
    setFeedback(null);

    const trimmedYear = certYear.trim();
    const trimmedVenue = certVenue.trim();
    const trimmedDate = certDate.trim();

    if (trimmedYear.length < 4 || trimmedYear.length > 16) {
      setFeedback({
        tone: 'error',
        text: 'Please enter a valid Competition Year (e.g. 2026).',
      });
      return;
    }
    if (trimmedVenue.length > 160) {
      setFeedback({
        tone: 'error',
        text: 'Competition Venue must be 160 characters or fewer.',
      });
      return;
    }
    if (trimmedDate.length > 64) {
      setFeedback({
        tone: 'error',
        text: 'Competition Date must be 64 characters or fewer.',
      });
      return;
    }

    setSavingCertConfig(true);
    try {
      try {
        await setDoc(doc(db, 'settings', 'competition'), {
          seasonYear: trimmedYear,
          certificateVenue: trimmedVenue,
          certificateDate: trimmedDate,
          circleEntryOpen: true,
          gpEntryOpen: true,
          updatedAt: serverTimestamp(),
        });
      } catch (writeErr) {
        handleFirestoreError(writeErr, OperationType.WRITE, 'settings/competition');
      }
      setCertYear(trimmedYear);
      setCertVenue(trimmedVenue);
      setCertDate(trimmedDate);
      setSavedCertConfig({
        year: trimmedYear,
        venue: trimmedVenue,
        date: trimmedDate,
        exists: true,
      });
      setFeedback({
        tone: 'success',
        text: `Saved certificate details (${trimmedYear}). Year, Date, and Venue can be updated anytime and are automatically applied to all certificates.`,
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Failed to save certificate details.',
      });
    } finally {
      setSavingCertConfig(false);
    }
  };

  const schoolEntriesParticipants = useMemo(() => {
    if (!selectedEntrySchool) return participants;
    return participants.filter((p) => p.schoolName === selectedEntrySchool);
  }, [participants, selectedEntrySchool]);

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    const tokenToRevoke = adminPanelLockToken;
    setAdminPanelLockToken(null);
    setAdminPanelLockExpiresAt(null);
    setShowChangePanelPwd(false);

    if (tokenToRevoke) {
      void lockAdminPanelSession(tokenToRevoke);
    }

    try {
      await signOutUser(tokenToRevoke);
    } finally {
      onNavigate('home');
    }
  };

  const handleAddParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);
    const school = GP_SCHOOLS.find((s) => s.name === addForm.schoolName);
    if (!school) {
      setFeedback({ tone: 'error', text: 'Please select a valid School Name.' });
      return;
    }
    if (addForm.dob.trim() && !isValidDob(addForm.dob)) {
      setFeedback({
        tone: 'error',
        text: 'D.O.B must be in DD/MM/YYYY format (e.g. 15/08/2016).',
      });
      return;
    }

    // Enforce max 1 entry per (School + Group + Boys/Girls + Event)
    const normalizedSchool = school.name.trim().replace(/\s+/g, ' ').toLowerCase();
    const existingSchoolSlot = participants.find(
      (p) =>
        p.schoolName.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedSchool &&
        p.group === addForm.group &&
        p.gender === addForm.gender &&
        p.events.includes(addForm.event),
    );
    if (existingSchoolSlot) {
      const genderLabel = addForm.gender === 'boys' ? 'Boys' : 'Girls';
      const eventLabel = SPORTS_EVENTS[addForm.event]?.nameEn ?? addForm.event;
      setFeedback({
        tone: 'error',
        text: `${school.name} already has an entry (${existingSchoolSlot.studentName}) in Group ${addForm.group} (${genderLabel}) – ${eventLabel}. Only 1 entry per event is allowed per school in the same group.`,
      });
      return;
    }

    // Enforce max 2 Track/Field events & Yoga/Gymnastics exclusivity against existing entries
    const existingSameStudent = participants.filter(
      (p) =>
        p.studentName.trim().replace(/\s+/g, ' ').toLowerCase() ===
          addForm.studentName.trim().replace(/\s+/g, ' ').toLowerCase() &&
        p.fatherName.trim().replace(/\s+/g, ' ').toLowerCase() ===
          addForm.fatherName.trim().replace(/\s+/g, ' ').toLowerCase() &&
        p.schoolName.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedSchool,
    );
    const existingEvents = new Set(existingSameStudent.flatMap((p) => p.events));
    const ruleError = checkStudentEventRuleConflict(existingEvents, addForm.event);
    if (ruleError) {
      setFeedback({
        tone: 'error',
        text: ruleError,
      });
      return;
    }

    setSavingAdd(true);
    try {
      const result = await submitSchoolEntriesWithChestNumbers({
        level: 'gp',
        schoolName: school.name,
        udiseCode: school.udiseCode,
        uid: user.uid,
        submissionPrefix: 'admin_sub',
        assignImmediately: false,
        rows: [
          {
            rowId: 1,
            participantName: addForm.studentName,
            fatherName: addForm.fatherName,
            dob: addForm.dob,
            studentClass: addForm.studentClass,
            gender: addForm.gender,
            group: addForm.group,
            event: addForm.event,
          },
        ],
      });

      const assigned = result.assignedRows[0];
      setShowAddModal(false);
      setAddForm(DEFAULT_FORM_STATE);
      await loadAdminData();
      setFeedback({
        tone: 'success',
        text:
          assigned.chestNo > 0
            ? `Added ${assigned.participantName} with existing permanent Chest No. ${assigned.chestNo} (matched same student in ${school.name}).`
            : `Added ${assigned.participantName} under ${school.name} (Chest No. Pending). Click "Generate Chest No. (School-wise)" once the school's entries are complete to assign consecutive Chest Numbers.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to add participant.',
      });
    } finally {
      setSavingAdd(false);
    }
  };

  const handleGenerateSchoolWise = async (targetSchoolName?: string) => {
    if (!user) return;
    setFeedback(null);
    setGeneratingTarget(targetSchoolName ?? 'ALL');
    try {
      const summary = await generateSchoolWiseChestNumbers({
        level: 'gp',
        uid: user.uid,
        pendingParticipants,
        targetSchoolName,
      });

      await loadAdminData();
      if (!targetSchoolName || pendingBySchool.length <= 1) {
        setShowGenerateModal(false);
      }

      const rangeText = summary.schoolsProcessed
        .map((s) =>
          s.startChestNo === s.endChestNo
            ? `${s.schoolName} (#${s.startChestNo})`
            : `${s.schoolName} (#${s.startChestNo}–#${s.endChestNo})`,
        )
        .join(', ');

      setFeedback({
        tone: 'success',
        text: `Permanently generated consecutive school-wise Chest Numbers: ${rangeText}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to generate school-wise Chest Numbers.',
      });
    } finally {
      setGeneratingTarget(null);
    }
  };

  const openEditModal = (p: ParticipantRecord) => {
    setEditingParticipant(p);
    setEditForm({
      schoolName: p.schoolName,
      studentName: p.studentName,
      fatherName: p.fatherName,
      dob: p.dob,
      studentClass: p.studentClass,
      gender: p.gender,
      group: p.group,
      event: p.events[0] ?? getGroupDefinition(p.group).events[0],
    });
    setFeedback(null);
  };

  const handleEditParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingParticipant) return;
    setFeedback(null);
    const school = GP_SCHOOLS.find((s) => s.name === editForm.schoolName);
    const udiseCode = school?.udiseCode ?? editingParticipant.udiseCode;
    if (editForm.dob.trim() && !isValidDob(editForm.dob)) {
      setFeedback({
        tone: 'error',
        text: 'D.O.B must be in DD/MM/YYYY format (e.g. 15/08/2016).',
      });
      return;
    }

    // Enforce max 1 entry per (School + Group + Boys/Girls + Event)
    const normalizedEditSchool = editForm.schoolName.trim().replace(/\s+/g, ' ').toLowerCase();
    const existingEditSchoolSlot = participants.find(
      (p) =>
        p.id !== editingParticipant.id &&
        p.schoolName.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedEditSchool &&
        p.group === editForm.group &&
        p.gender === editForm.gender &&
        p.events.includes(editForm.event),
    );
    if (existingEditSchoolSlot) {
      const genderLabel = editForm.gender === 'boys' ? 'Boys' : 'Girls';
      const eventLabel = SPORTS_EVENTS[editForm.event]?.nameEn ?? editForm.event;
      setFeedback({
        tone: 'error',
        text: `${editForm.schoolName} already has an entry (${existingEditSchoolSlot.studentName}) in Group ${editForm.group} (${genderLabel}) – ${eventLabel}. Only 1 entry per event is allowed per school in the same group.`,
      });
      return;
    }

    // Enforce max 2 Track/Field events & Yoga/Gymnastics exclusivity against other entries
    const otherSameStudentEntries = participants.filter(
      (p) =>
        p.id !== editingParticipant.id &&
        p.studentName.trim().replace(/\s+/g, ' ').toLowerCase() ===
          editForm.studentName.trim().replace(/\s+/g, ' ').toLowerCase() &&
        p.fatherName.trim().replace(/\s+/g, ' ').toLowerCase() ===
          editForm.fatherName.trim().replace(/\s+/g, ' ').toLowerCase() &&
        p.schoolName.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedEditSchool,
    );
    const otherEvents = new Set(otherSameStudentEntries.flatMap((p) => p.events));
    const editRuleError = checkStudentEventRuleConflict(otherEvents, editForm.event);
    if (editRuleError) {
      setFeedback({
        tone: 'error',
        text: editRuleError,
      });
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateParticipantRetainingChestNo({
        level: 'gp',
        participant: editingParticipant,
        uid: user.uid,
        updates: {
          studentName: editForm.studentName,
          fatherName: editForm.fatherName,
          dob: editForm.dob,
          studentClass: editForm.studentClass,
          schoolName: editForm.schoolName,
          udiseCode,
          group: editForm.group,
          gender: editForm.gender,
          event: editForm.event,
        },
      });
      setEditingParticipant(null);
      await loadAdminData();
      setFeedback({
        tone: 'success',
        text:
          updated.chestNo > 0
            ? `Updated ${updated.studentName}. Permanent Chest No. ${updated.chestNo} remained unchanged.`
            : `Updated pending entry for ${updated.studentName}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update participant.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingParticipant || !user) return;
    setDeletingBusy(true);
    setFeedback(null);
    try {
      const removed = deletingParticipant;
      const result = await deleteParticipantAndRescheduleChestNumbers({
        level: 'gp',
        participantToDelete: removed,
        allParticipants: participants,
        uid: user.uid,
      });
      setDeletingParticipant(null);
      await loadAdminData();
      setFeedback({
        tone: 'success',
        text:
          removed.chestNo === 0
            ? `Removed pending entry for ${removed.studentName}.`
            : result.rescheduled
              ? `Removed ${removed.studentName} (was Chest No. ${removed.chestNo}) and rescheduled Chest Numbers cleanly (1–${result.newHighestChestNo}, ${result.updatedEntriesCount} entr${result.updatedEntriesCount === 1 ? 'y' : 'ies'} updated).`
              : `Removed event entry for ${removed.studentName}. Chest No. ${removed.chestNo} remains active for their other event(s).`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete participant.',
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleDraftEventPositionChange = (
    participant: ParticipantRecord,
    nextPosition: '' | EventPositionKey,
  ) => {
    setDraftEventPositions((prev) => {
      const next = { ...prev };
      // Prevent duplicate position within the same Group + Gender + Event
      if (nextPosition) {
        for (const other of eventWiseParticipants) {
          if (
            other.id !== participant.id &&
            other.gender === participant.gender &&
            next[other.id] === nextPosition
          ) {
            next[other.id] = '';
          }
        }
      }
      next[participant.id] = nextPosition;
      return next;
    });
  };

  const handleSubmitEventPositionsToResult = async () => {
    if (!user) return;
    setFeedback(null);

    const gendersToProcess: Gender[] =
      evListGender === 'all' ? (['boys', 'girls'] as Gender[]) : [evListGender];

    const payloads: {
      gender: Gender;
      slots: Record<SubmittedPositionField, string>;
      assignedCount: number;
      existingRec?: EventResultRecord;
    }[] = [];

    for (const gender of gendersToProcess) {
      const groupParticipants = eventWiseParticipants.filter((p) => p.gender === gender);
      const existingRec = results.find(
        (r) => r.group === evListGroup && r.gender === gender && r.eventId === evListEvent,
      );

      const slots: Record<SubmittedPositionField, string> = {
        submittedFirstId: '',
        submittedSecondId: '',
        submittedThirdId: '',
        fourthParticipantId: '',
        fifthParticipantId: '',
        sixthParticipantId: '',
        seventhParticipantId: '',
      };

      let assignedCount = 0;
      for (const p of groupParticipants) {
        const pos = draftEventPositions[p.id] ?? '';
        if (!pos) continue;
        const opt = POSITION_OPTIONS.find((o) => o.value === pos);
        if (opt) {
          slots[opt.field] = p.id;
          assignedCount += 1;
        }
      }

      if (assignedCount > 0 || existingRec) {
        payloads.push({ gender, slots, assignedCount, existingRec });
      }
    }

    if (payloads.length === 0) {
      setFeedback({
        tone: 'error',
        text: 'Select at least one position (First to Seventh) before submitting to the Result tab.',
      });
      return;
    }

    setSubmittingEventPositions(true);
    try {
      for (const item of payloads) {
        await submitEventWisePositions({
          level: 'gp',
          group: evListGroup,
          gender: item.gender,
          eventId: evListEvent,
          ...item.slots,
          existingOfficial: item.existingRec
            ? {
                firstParticipantId: item.existingRec.firstParticipantId,
                secondParticipantId: item.existingRec.secondParticipantId,
                thirdParticipantId: item.existingRec.thirdParticipantId,
                officialSaved: item.existingRec.officialSaved,
              }
            : undefined,
          uid: user.uid,
        });
      }

      await loadAdminData();

      // Point Result tab directly to the submitted category so it's ready right away
      const firstSubmitted = payloads.find((p) => p.assignedCount > 0) ?? payloads[0];
      if (firstSubmitted) {
        setResGroup(evListGroup);
        setResGender(firstSubmitted.gender);
        setResEvent(evListEvent);
      }

      const summaryLabels = payloads
        .map(
          (item) =>
            `${item.gender === 'boys' ? 'Boys' : 'Girls'} (${item.assignedCount} position${item.assignedCount === 1 ? '' : 's'})`,
        )
        .join(', ');

      setFeedback({
        tone: 'success',
        text: `Submitted First–Seventh positions for Group ${evListGroup} — ${SPORTS_EVENTS[evListEvent].nameEn} [${summaryLabels}] to the Result Management tab. Assign 1st–3rd positions in Result Management and click "Save Official Result".`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit Event-wise positions.',
      });
    } finally {
      setSubmittingEventPositions(false);
    }
  };

  const handleOfficialRowPositionChange = (
    participantId: string,
    nextPosition: '' | OfficialPositionKey,
  ) => {
    setFirstId((prev) =>
      nextPosition === 'first' ? participantId : prev === participantId ? '' : prev,
    );
    setSecondId((prev) =>
      nextPosition === 'second' ? participantId : prev === participantId ? '' : prev,
    );
    setThirdId((prev) =>
      nextPosition === 'third' ? participantId : prev === participantId ? '' : prev,
    );
  };

  const handleSaveResult = async () => {
    if (!user) return;
    setFeedback(null);

    if (submittedResultCandidates.length === 0 || !activeSubmittedResultRecord) {
      setFeedback({
        tone: 'error',
        text: 'Submit First–Seventh positions from the Event-wise Lists tab first before saving the Official Result.',
      });
      return;
    }

    if (!firstId && !secondId && !thirdId) {
      setFeedback({
        tone: 'error',
        text: 'Please assign at least 1st Position before clicking Save Official Result.',
      });
      return;
    }

    setSavingResult(true);
    try {
      await saveOfficialEventResult({
        level: 'gp',
        group: resGroup,
        gender: resGender,
        eventId: resEvent,
        firstParticipantId: firstId,
        secondParticipantId: secondId,
        thirdParticipantId: thirdId,
        submittedFirstId: activeSubmittedResultRecord.submittedFirstId,
        submittedSecondId: activeSubmittedResultRecord.submittedSecondId,
        submittedThirdId: activeSubmittedResultRecord.submittedThirdId,
        fourthParticipantId: activeSubmittedResultRecord.fourthParticipantId,
        fifthParticipantId: activeSubmittedResultRecord.fifthParticipantId,
        sixthParticipantId: activeSubmittedResultRecord.sixthParticipantId,
        seventhParticipantId: activeSubmittedResultRecord.seventhParticipantId,
        uid: user.uid,
      });
      await loadAdminData();
      setFeedback({
        tone: 'success',
        text: `Official Result saved for Group ${resGroup} (${resGender === 'boys' ? 'Boys' : 'Girls'}) — ${SPORTS_EVENTS[resEvent].nameEn}.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to save official result.',
      });
    } finally {
      setSavingResult(false);
    }
  };

  if (
    !authReady ||
    adminChecking ||
    adminConsoleStatusLoading ||
    !user ||
    !isAdmin ||
    !adminConsoleUnlocked
  ) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">
          {signingOut ? 'Signing out...' : t.adminLogin.verifying}
        </p>
      </div>
    );
  }

  const navItems: {
    id: AdminSection;
    label: string;
    description: string;
    metric: string;
    icon: typeof LayoutDashboard;
  }[] = [
    {
      id: 'overview',
      label: 'Dashboard Overview',
      description: 'Group-wise, Event-wise, and 17 School-wise breakdowns',
      metric: `${stats.totalParticipants} total entries`,
      icon: LayoutDashboard,
    },
    {
      id: 'participants',
      label: t.adminDashboard.navParticipants,
      description: 'Search students, edit entries, and generate school-wise Chest Numbers',
      metric:
        pendingParticipants.length > 0
          ? `${pendingParticipants.length} pending Chest No.`
          : `${stats.totalParticipants} registered`,
      icon: Users,
    },
    {
      id: 'excel',
      label: t.adminDashboard.navExcel,
      description: 'Inspect and print school-wise participant lists across all 17 schools',
      metric: `${stats.totalSubmissions} submissions`,
      icon: FileSpreadsheet,
    },
    {
      id: 'events',
      label: 'Event-wise Lists',
      description: 'Filter by Group & Event, pick First–Seventh positions, submit & print',
      metric: `${Object.keys(SPORTS_EVENTS).length} events`,
      icon: ClipboardList,
    },
    {
      id: 'results',
      label: t.adminDashboard.navResults,
      description: 'Assign final 1st–3rd positions from submitted lists and save Official Results',
      metric: `${submittedEventSummaries.length} submitted event${submittedEventSummaries.length === 1 ? '' : 's'}`,
      icon: Trophy,
    },
    {
      id: 'certificates',
      label: t.adminDashboard.navCertificates,
      description: 'Set Year/Date/Venue and print event-wise Landscape A4 final certificates',
      metric: `${certificateRecords.length} winner${certificateRecords.length === 1 ? '' : 's'} ready`,
      icon: Award,
    },
    {
      id: 'admin-panel',
      label: 'Admin Panel',
      description: 'Admin Login Password and 17 School-wise entry passwords',
      metric: adminPanelUnlocked ? 'Unlocked' : 'Locked · Password Required',
      icon: Settings,
    },
  ];

  const allEventIds = Object.keys(SPORTS_EVENTS) as EventId[];
  const evListGroupDef = getGroupDefinition(evListGroup);
  const resGroupDef = getGroupDefinition(resGroup);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F4F9FD] flex flex-col print:min-h-0 print:bg-white">
      {/* Unified Admin Header */}
      <div className="bg-[#E0F2FE] text-slate-900 border-b border-[#BAE6FD] print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-sky-800">
              {t.adminDashboard.signedInLabel}: A.M
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.adminDashboard.title}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {section !== 'menu' && (
              <button
                type="button"
                onClick={() => setSection('menu')}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#7C2D12] bg-[#FFF3E0] border border-[#F6C88F] hover:bg-[#FFE4BD] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>All Options</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-sky-950 bg-white border border-sky-200 hover:bg-sky-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>{t.adminDashboard.returnHome}</span>
            </button>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{signingOut ? 'Signing Out...' : t.adminDashboard.signOut}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Active Section Header Bar (no extra sibling tabs) */}
      {section !== 'menu' && (() => {
        const activeItem = navItems.find((item) => item.id === section);
        if (!activeItem) return null;
        const ActiveIcon = activeItem.icon;
        return (
          <div className="bg-white/95 border-b border-sky-100 print:hidden">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FFF3E0] border border-[#F6C88F] text-[#7C2D12] text-sm font-semibold">
                <ActiveIcon className="w-4 h-4 shrink-0 text-[#C2410C]" />
                <span>{activeItem.label}</span>
              </div>
              <button
                type="button"
                onClick={() => setSection('menu')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Back</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Admin Workspace Layout */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 flex flex-col gap-8 print:max-w-none print:p-0 print:block">
        {/* Main Viewport */}
        <main className="flex-1 min-w-0 space-y-6 print:space-y-0">
          {loadingData && (
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 text-sm text-slate-600 print:hidden">
              {t.adminDashboard.loadingData}
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 p-4 rounded-xl border text-sm print:hidden ${
                feedback.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss notification"
                className="text-current opacity-70 hover:opacity-100 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* FIRST PAGE: KPI SUMMARY + ALL 6 DASHBOARD OPTIONS */}
          {section === 'menu' && (
            <section className="space-y-6">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-slate-900">
                  Admin Dashboard
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Select any section below to manage participants, school entries, event-wise lists,
                  results, or certificates.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="bg-white border border-slate-200 border-t-4 border-t-orange-400 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {t.adminDashboard.kpiTotalParticipants}
                  </p>
                  <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900">
                    {stats.totalParticipants}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 border-t-4 border-t-orange-400 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {t.adminDashboard.kpiTotalBoys}
                  </p>
                  <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900">
                    {stats.totalBoys}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 border-t-4 border-t-orange-400 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {t.adminDashboard.kpiTotalGirls}
                  </p>
                  <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900">
                    {stats.totalGirls}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 border-t-4 border-t-orange-400 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {t.adminDashboard.kpiTotalSubmissions}
                  </p>
                  <p className="mt-2 font-mono-num text-3xl font-semibold text-slate-900">
                    {stats.totalSubmissions}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className="group w-full rounded-2xl border border-[#F6C88F] bg-[#FFF3E0] hover:bg-[#FFE4BD] hover:border-[#F0A854] p-4 sm:p-5 min-h-[126px] sm:min-h-[138px] text-left transition-colors flex flex-col justify-between gap-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#FFE0B2] group-hover:bg-[#FFCC80] text-[#B45309] flex items-center justify-center shrink-0 transition-colors">
                          <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#C2410C]/70 group-hover:translate-x-0.5 group-hover:text-[#9A3412] transition-all shrink-0 mt-1" />
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold tracking-tight text-[#431407] leading-snug">
                          {item.label}
                        </h3>
                        <p className="mt-1 text-[11px] sm:text-xs font-mono-num font-medium truncate text-[#9A3412]">
                          {item.metric}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* DASHBOARD OVERVIEW TAB (Group-wise + Event-wise + School-wise Breakdowns) */}
          {section === 'overview' && (
            <>
              {/* Group-wise & Event-wise Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-900">
                      {t.adminDashboard.groupBreakdownTitle}
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {ALL_GROUPS.map((groupId) => {
                      const def = getGroupDefinition(groupId);
                      return (
                        <div
                          key={groupId}
                          className="px-6 py-3.5 flex items-center justify-between text-sm"
                        >
                          <span className="font-medium text-slate-800">{def.labelEn}</span>
                          <span className="font-mono-num text-slate-600">
                            {stats.groupCounts[groupId]} {t.adminDashboard.eventsCountSuffix}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-900">
                      {t.adminDashboard.eventBreakdownTitle}
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {allEventIds.map((evId) => {
                      const ev = SPORTS_EVENTS[evId];
                      return (
                        <div
                          key={evId}
                          className="px-6 py-3 flex items-center justify-between text-sm"
                        >
                          <span className="text-slate-800">{ev.nameEn}</span>
                          <span className="font-mono-num text-slate-600">
                            {stats.eventCounts[evId]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* School-wise Breakdown (All 17 Primary Schools) */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    School-wise Participants (17 Primary Schools)
                  </h2>
                  <span className="text-xs font-mono-num text-slate-500">
                    Chest Range · U-DISE · Count
                  </span>
                </div>
                <div className="divide-y divide-slate-200">
                  {stats.schoolCounts.map((row) => (
                    <div
                      key={row.udiseCode}
                      className="px-6 py-3 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-mono-num text-xs text-slate-400 mr-2.5">
                          {String(row.sl).padStart(2, '0')}
                        </span>
                        <span className="font-medium text-slate-800">{row.schoolName}</span>
                      </div>
                      <div className="flex items-center gap-4 shrink-0 font-mono-num text-xs">
                        {row.minChest !== null && row.maxChest !== null ? (
                          <span className="text-slate-700 font-semibold">
                            #{row.minChest}
                            {row.maxChest !== row.minChest ? `–#${row.maxChest}` : ''}
                          </span>
                        ) : row.pendingCount > 0 ? (
                          <span className="text-amber-700">Pending</span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                        <span className="text-slate-400 hidden sm:inline">{row.udiseCode}</span>
                        <span className="text-slate-700 font-semibold w-8 text-right">
                          {row.count}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* PARTICIPANTS DIRECTORY WITH PERMANENT SCHOOL-WISE CONSECUTIVE CHEST NO. */}
          {section === 'participants' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:border-0 print:rounded-none print:overflow-visible">
              {/* Print-only official sheet header */}
              <div className="hidden print:block pb-4 mb-4 border-b-2 border-slate-800 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  {t.brandName}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950 uppercase">
                  Participants Directory List
                </h2>
                <p className="mt-1 text-sm font-medium text-slate-800">
                  {schoolFilter || 'All Primary Schools'} &bull;{' '}
                  {groupFilter === 'all' ? 'All Groups' : `Group ${groupFilter}`} &bull;{' '}
                  {genderFilter === 'all'
                    ? 'Boys & Girls'
                    : genderFilter === 'boys'
                      ? 'Boys'
                      : 'Girls'}
                </p>
              </div>

              <div className="p-6 border-b border-slate-200 print:hidden">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t.adminDashboard.participantsTitle}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Chest Numbers are assigned consecutively school-by-school (one school finishes
                      before the next starts), shared across multiple events for the same student,
                      and permanently saved in Firestore.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={reschedulingChestNos || participants.length === 0}
                      onClick={() => void handleManualRescheduleChestNumbers()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw
                        className={`w-4 h-4 shrink-0 ${reschedulingChestNos ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {reschedulingChestNos ? 'Rescheduling...' : 'Reschedule Chest No.'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowGenerateModal(true)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Hash className="w-4 h-4 shrink-0" />
                      <span>
                        Generate Chest No. (School-wise)
                        {pendingParticipants.length > 0 ? ` (${pendingParticipants.length})` : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAddForm(DEFAULT_FORM_STATE);
                        setShowAddModal(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>Add Participant</span>
                    </button>
                  </div>
                </div>

                {/* Filter Controls */}
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="relative lg:col-span-2">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, father's name, or Chest No..."
                      className="w-full pl-9 pr-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  <select
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value as 'all' | AgeGroup)}
                    aria-label={t.adminDashboard.colGroup}
                    className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="all">{t.adminDashboard.filterAllGroups}</option>
                    {ALL_GROUPS.map((g) => {
                      const def = getGroupDefinition(g);
                      return (
                        <option key={g} value={g}>
                          {def.labelEn}
                        </option>
                      );
                    })}
                  </select>

                  <select
                    value={genderFilter}
                    onChange={(e) => setGenderFilter(e.target.value as 'all' | Gender)}
                    aria-label={t.adminDashboard.colCategory}
                    className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="all">{t.adminDashboard.filterAllGenders}</option>
                    <option value="boys">{t.adminDashboard.boys}</option>
                    <option value="girls">{t.adminDashboard.girls}</option>
                  </select>

                  <select
                    value={eventFilter}
                    onChange={(e) => setEventFilter(e.target.value as 'all' | EventId)}
                    aria-label={t.adminDashboard.colEvents}
                    className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="all">{t.adminDashboard.filterAllEvents}</option>
                    {allEventIds.map((evId) => (
                      <option key={evId} value={evId}>
                        {SPORTS_EVENTS[evId].nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <select
                    value={schoolFilter}
                    onChange={(e) => setSchoolFilter(e.target.value)}
                    aria-label={t.adminDashboard.colSchool}
                    className="w-full sm:max-w-sm px-3 py-2 min-h-[40px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">All Schools (17)</option>
                    {GP_SCHOOLS.map((school) => (
                      <option key={school.udiseCode} value={school.name}>
                        {school.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setGroupFilter('all');
                      setGenderFilter('all');
                      setEventFilter('all');
                      setSchoolFilter('');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-slate-600 hover:text-slate-950 self-start sm:self-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.adminDashboard.resetFilters}</span>
                  </button>
                </div>
              </div>

              {filteredParticipants.length === 0 ? (
                <div className="px-6 py-12 text-center max-w-lg mx-auto">
                  <p className="text-base font-semibold text-slate-900">
                    {t.adminDashboard.emptyParticipantsTitle}
                  </p>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Use &ldquo;Add Participant&rdquo; above or submit entries to generate permanent
                    serial Chest Numbers starting from 1.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[1140px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                        <th className="py-3 px-3 w-14">SL NO</th>
                        <th className="py-3 px-3 w-28">CHEST NO.</th>
                        <th className="py-3 px-3">PARTICIPANT&apos;S NAME</th>
                        <th className="py-3 px-3">FATHER&apos;S NAME</th>
                        <th className="py-3 px-3 whitespace-nowrap min-w-[112px]">D.O.B</th>
                        <th className="py-3 px-3">CLASS</th>
                        <th className="py-3 px-3">BOYS/GIRLS</th>
                        <th className="py-3 px-3">GROUP</th>
                        <th className="py-3 px-3">EVENT</th>
                        <th className="py-3 px-3">SCHOOL NAME</th>
                        <th className="py-3 px-3">U-DISE CODE</th>
                        <th className="py-3 px-3 text-right print:hidden">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredParticipants.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 font-mono-num text-xs text-slate-500">
                            {idx + 1}
                          </td>
                          <td
                            className={`py-3 px-3 font-mono-num ${
                              p.chestNo > 0
                                ? 'font-bold text-slate-950'
                                : 'text-xs font-medium text-amber-700'
                            }`}
                          >
                            {formatChestNo(p.chestNo)}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-900">{p.studentName}</td>
                          <td className="py-3 px-3 text-slate-700">{p.fatherName || '—'}</td>
                          <td className="py-3 px-3 font-mono-num text-xs text-slate-700 whitespace-nowrap">
                            {p.dob || '—'}
                          </td>
                          <td className="py-3 px-3 text-slate-700">{p.studentClass || '—'}</td>
                          <td className="py-3 px-3 text-slate-700">
                            {p.gender === 'boys' ? t.adminDashboard.boys : t.adminDashboard.girls}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-slate-700">{p.group}</td>
                          <td className="py-3 px-3 text-slate-700">
                            {p.events
                              .map((evId) => SPORTS_EVENTS[evId]?.nameEn ?? evId)
                              .join(', ')}
                          </td>
                          <td className="py-3 px-3 text-slate-700">{p.schoolName}</td>
                          <td className="py-3 px-3 font-mono-num text-xs text-slate-600">
                            {p.udiseCode || '—'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap print:hidden">
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              aria-label={`Edit ${p.studentName}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors mr-1"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingParticipant(p)}
                              aria-label={`Delete ${p.studentName}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Print-only official signature block */}
              <div className="hidden print:flex justify-between items-end pt-14 px-2 text-xs text-slate-700">
                <div className="text-center">
                  <div className="w-52 border-t border-slate-600 pt-1">
                    Prepared By / Teacher-in-Charge
                  </div>
                </div>
                <div className="text-center">
                  <div className="w-52 border-t border-slate-600 pt-1">
                    Convener / Secretary Signature
                  </div>
                </div>
              </div>

              {/* Bottom Print & PDF Action Bar */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <p className="text-xs text-slate-600">
                  Showing{' '}
                  <span className="font-mono-num font-semibold text-slate-900">
                    {filteredParticipants.length}
                  </span>{' '}
                  participant entr{filteredParticipants.length === 1 ? 'y' : 'ies'}
                </p>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={filteredParticipants.length === 0}
                    onClick={handleExportParticipantsPdf}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredParticipants.length === 0}
                    onClick={handlePrintParticipantsList}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>Print Participants List</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* EVENT-WISE LISTS */}
          {section === 'events' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:border-0 print:rounded-none print:overflow-visible">
                {/* Print-only official sheet header */}
                <div className="hidden print:block pb-4 mb-4 border-b-2 border-slate-800 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    {t.brandName}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-950 uppercase">
                    Event-wise Student List
                  </h2>
                  <p className="mt-1 text-sm font-medium text-slate-800">
                    {getGroupDefinition(evListGroup).labelEn} &bull;{' '}
                    {evListGender === 'all'
                      ? 'Boys & Girls'
                      : evListGender === 'boys'
                        ? 'Boys'
                        : 'Girls'}{' '}
                    &bull; {SPORTS_EVENTS[evListEvent].nameEn}
                  </p>
                </div>

                {/* Screen header & filters */}
                <div className="p-6 border-b border-slate-200 print:hidden">
                  <h2 className="text-lg font-semibold text-slate-900">Event-wise Student List</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Select Group, Boys/Girls category, and Event to view participants, assign First
                    to Seventh positions, and print the official event sheet.
                  </p>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={evListGroup}
                      onChange={(e) => setEvListGroup(e.target.value as AgeGroup)}
                      aria-label="Event list group"
                      className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {ALL_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {getGroupDefinition(g).labelEn}
                        </option>
                      ))}
                    </select>

                    <select
                      value={evListGender}
                      onChange={(e) => setEvListGender(e.target.value as 'all' | Gender)}
                      aria-label="Event list category"
                      className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="all">Boys & Girls</option>
                      <option value="boys">Boys</option>
                      <option value="girls">Girls</option>
                    </select>

                    <select
                      value={evListEvent}
                      onChange={(e) => setEvListEvent(e.target.value as EventId)}
                      aria-label="Event list sport"
                      className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {evListGroupDef.events.map((evId) => (
                        <option key={evId} value={evId}>
                          {SPORTS_EVENTS[evId].nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {eventWiseParticipants.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500">
                    No participants registered for Group {evListGroup} —{' '}
                    {SPORTS_EVENTS[evListEvent].nameEn} yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full text-left border-collapse min-w-[820px] print:min-w-0 print:border print:border-slate-400">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 print:border-slate-400">
                          <th className="py-3 px-4 w-16 print:border print:border-slate-400 print:py-2 print:px-2">
                            SL NO
                          </th>
                          <th className="py-3 px-4 w-28 print:border print:border-slate-400 print:py-2 print:px-2">
                            CHEST NO.
                          </th>
                          <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                            PARTICIPANT&apos;S NAME
                          </th>
                          <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                            FATHER&apos;S NAME
                          </th>
                          <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                            CLASS
                          </th>
                          <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                            BOYS/GIRLS
                          </th>
                          <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                            SCHOOL NAME
                          </th>
                          <th className="py-3 px-4 w-40 print:border print:border-slate-400 print:py-2 print:px-2">
                            POSITION
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm print:divide-slate-400">
                        {eventWiseParticipants.map((p, idx) => {
                          const currentPos = draftEventPositions[p.id] ?? '';
                          const currentPosLabel =
                            POSITION_OPTIONS.find((opt) => opt.value === currentPos)?.label ?? '';
                          return (
                            <tr key={p.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-mono-num text-xs text-slate-500 print:border print:border-slate-400 print:py-2 print:px-2 print:text-slate-900">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-4 font-mono-num font-bold text-slate-950 print:border print:border-slate-400 print:py-2 print:px-2">
                                {formatChestNo(p.chestNo)}
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900 print:border print:border-slate-400 print:py-2 print:px-2">
                                {p.studentName}
                              </td>
                              <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                                {p.fatherName || '—'}
                              </td>
                              <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                                {p.studentClass || '—'}
                              </td>
                              <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                                {p.gender === 'boys' ? 'Boys' : 'Girls'}
                              </td>
                              <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                                {p.schoolName}
                              </td>
                              <td className="py-2.5 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                                <select
                                  value={currentPos}
                                  disabled={submittingEventPositions}
                                  onChange={(e) =>
                                    handleDraftEventPositionChange(
                                      p,
                                      e.target.value as '' | EventPositionKey,
                                    )
                                  }
                                  aria-label={`Position for ${p.studentName}`}
                                  className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50 print:hidden"
                                >
                                  <option value="">Select Position</option>
                                  {POSITION_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <span className="hidden print:inline font-semibold text-slate-900">
                                  {currentPosLabel}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Print-only official signature block */}
                <div className="hidden print:flex justify-between items-end pt-14 px-2 text-xs text-slate-700">
                  <div className="text-center">
                    <div className="w-48 border-t border-slate-600 pt-1">
                      Event Judge / Official Signature
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="w-48 border-t border-slate-600 pt-1">
                      Convener / Secretary Signature
                    </div>
                  </div>
                </div>

                {/* Bottom Submit to Result & Print Action Bar */}
                <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                    <span>
                      Total Participants:{' '}
                      <span className="font-mono-num font-semibold text-slate-900">
                        {eventWiseParticipants.length}
                      </span>
                    </span>
                    {hasUnsavedEventPositions && (
                      <span className="text-amber-800 font-medium">
                        &bull; Click Submit to Result to send selected positions
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={submittingEventPositions || eventWiseParticipants.length === 0}
                      onClick={() => void handleSubmitEventPositionsToResult()}
                      className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>
                        {submittingEventPositions ? 'Submitting...' : 'Submit to Result'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={eventWiseParticipants.length === 0}
                      onClick={handleExportEventWisePdf}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={eventWiseParticipants.length === 0}
                      onClick={handlePrintEventWiseList}
                      className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-4 h-4 shrink-0" />
                      <span>Print Event-wise List</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* SCHOOL ENTRIES TAB */}
          {section === 'excel' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:border-0 print:rounded-none print:overflow-visible">
              {/* Print-only official sheet header */}
              <div className="hidden print:block pb-4 mb-4 border-b-2 border-slate-800 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  {t.brandName}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950 uppercase">
                  School Entries List
                </h2>
                <p className="mt-1 text-sm font-medium text-slate-800">
                  {selectedEntrySchool
                    ? `${selectedEntrySchool} (U-DISE: ${GP_SCHOOLS.find((s) => s.name === selectedEntrySchool)?.udiseCode ?? '—'})`
                    : 'All Primary Schools (17 Schools)'}
                </p>
              </div>

              <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {t.adminDashboard.excelAdminTitle}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Inspect and print school-wise participant records with permanently assigned
                    Chest Numbers.
                  </p>
                </div>

                <select
                  value={selectedEntrySchool}
                  onChange={(e) => setSelectedEntrySchool(e.target.value)}
                  aria-label="Filter school entries"
                  className="w-full sm:w-72 px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="">All Schools (17)</option>
                  {GP_SCHOOLS.map((school) => (
                    <option key={school.udiseCode} value={school.name}>
                      {school.name}
                    </option>
                  ))}
                </select>
              </div>

              {schoolEntriesParticipants.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500">
                  No submitted entries found for the selected school yet.
                </div>
              ) : (
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full text-left border-collapse min-w-[920px] print:min-w-0 print:border print:border-slate-400">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 print:border-slate-400">
                        <th className="py-3 px-4 w-16 print:border print:border-slate-400 print:py-2 print:px-2">
                          SL NO
                        </th>
                        <th className="py-3 px-4 w-28 print:border print:border-slate-400 print:py-2 print:px-2">
                          CHEST NO.
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          PARTICIPANT&apos;S NAME
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          FATHER&apos;S NAME
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          GROUP
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          BOYS/GIRLS
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          EVENT
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          SCHOOL NAME
                        </th>
                        <th className="py-3 px-4 print:border print:border-slate-400 print:py-2 print:px-2">
                          U-DISE CODE
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm print:divide-slate-400">
                      {schoolEntriesParticipants.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-500 print:border print:border-slate-400 print:py-2 print:px-2 print:text-slate-900">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4 font-mono-num font-bold text-slate-950 print:border print:border-slate-400 print:py-2 print:px-2">
                            {formatChestNo(p.chestNo)}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 print:border print:border-slate-400 print:py-2 print:px-2">
                            {p.studentName}
                          </td>
                          <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                            {p.fatherName || '—'}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                            {p.group}
                          </td>
                          <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                            {p.gender === 'boys' ? 'Boys' : 'Girls'}
                          </td>
                          <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                            {p.events
                              .map((evId) => SPORTS_EVENTS[evId]?.nameEn ?? evId)
                              .join(', ')}
                          </td>
                          <td className="py-3 px-4 text-slate-700 print:border print:border-slate-400 print:py-2 print:px-2">
                            {p.schoolName}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-600 print:border print:border-slate-400 print:py-2 print:px-2 print:text-slate-900">
                            {p.udiseCode || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Print-only official signature block */}
              <div className="hidden print:flex justify-between items-end pt-14 px-2 text-xs text-slate-700">
                <div className="text-center">
                  <div className="w-52 border-t border-slate-600 pt-1">
                    Head Teacher / School In-Charge
                  </div>
                </div>
                <div className="text-center">
                  <div className="w-52 border-t border-slate-600 pt-1">
                    Convener / Secretary Signature
                  </div>
                </div>
              </div>

              {/* Bottom Print Action Bar */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <p className="text-xs text-slate-600">
                  Total Entries:{' '}
                  <span className="font-mono-num font-semibold text-slate-900">
                    {schoolEntriesParticipants.length}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={schoolEntriesParticipants.length === 0}
                    onClick={handleExportSchoolEntriesPdf}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={schoolEntriesParticipants.length === 0}
                    onClick={handlePrintSchoolEntries}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>Print School Entries</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* RESULT MANAGEMENT & RESULT SHEET WITH CHEST NO. */}
          {section === 'results' && (
            <div className="space-y-6 print:space-y-0">
              <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 print:hidden">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    {t.adminDashboard.resultsAdminTitle}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                    Review participants submitted from Event-wise Lists (First to Seventh), assign
                    final 1st, 2nd, and 3rd positions, and click Save Official Result.
                  </p>
                </div>

                {/* Quick selector for events submitted from Event-wise Lists */}
                {submittedEventSummaries.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Submitted from Event-wise Lists ({submittedEventSummaries.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {submittedEventSummaries.map(({ rec, count }) => {
                        const isSelected =
                          rec.group === resGroup &&
                          rec.gender === resGender &&
                          rec.eventId === resEvent;
                        return (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => {
                              setResGroup(rec.group);
                              setResGender(rec.gender);
                              setResEvent(rec.eventId);
                            }}
                            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors text-left ${
                              isSelected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Group {rec.group} · {rec.gender === 'boys' ? 'Boys' : 'Girls'} ·{' '}
                            {SPORTS_EVENTS[rec.eventId]?.nameEn ?? rec.eventId} ({count}){' '}
                            <span
                              className={
                                isSelected
                                  ? rec.officialSaved
                                    ? 'text-emerald-300'
                                    : 'text-orange-300'
                                  : rec.officialSaved
                                    ? 'text-emerald-700'
                                    : 'text-orange-700'
                              }
                            >
                              · {rec.officialSaved ? 'Official Saved' : 'Pending 1st–3rd'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      {t.adminDashboard.resultsSelectGroup}
                    </label>
                    <select
                      value={resGroup}
                      onChange={(e) => setResGroup(e.target.value as AgeGroup)}
                      className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {ALL_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {getGroupDefinition(g).labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      {t.adminDashboard.resultsSelectCategory}
                    </label>
                    <select
                      value={resGender}
                      onChange={(e) => setResGender(e.target.value as Gender)}
                      className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="boys">{t.adminDashboard.boys}</option>
                      <option value="girls">{t.adminDashboard.girls}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      {t.adminDashboard.resultsSelectEvent}
                    </label>
                    <select
                      value={resEvent}
                      onChange={(e) => setResEvent(e.target.value as EventId)}
                      className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      {resGroupDef.events.map((evId) => (
                        <option key={evId} value={evId}>
                          {SPORTS_EVENTS[evId].nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Submitted First-to-Seventh shortlist from Event-wise Lists */}
                {submittedResultCandidates.length === 0 ? (
                  <div className="p-5 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-sm text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span>
                      No First–Seventh positions submitted from Event-wise Lists for Group{' '}
                      <strong>{resGroup}</strong> ({resGender === 'boys' ? 'Boys' : 'Girls'}) —{' '}
                      <strong>{SPORTS_EVENTS[resEvent].nameEn}</strong> yet.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEvListGroup(resGroup);
                        setEvListGender(resGender);
                        setEvListEvent(resEvent);
                        setSection('events');
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Open Event-wise Lists
                    </button>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-700">
                        Submitted from Event-wise List (First to Seventh)
                      </p>
                      <span className="text-xs font-mono-num text-slate-500">
                        {submittedResultCandidates.length} participant
                        {submittedResultCandidates.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm min-w-[760px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-4 w-28">SUBMITTED POS.</th>
                            <th className="py-2.5 px-4 w-24">CHEST NO.</th>
                            <th className="py-2.5 px-4">PARTICIPANT&apos;S NAME</th>
                            <th className="py-2.5 px-4">FATHER&apos;S NAME</th>
                            <th className="py-2.5 px-4">SCHOOL NAME</th>
                            <th className="py-2.5 px-4 w-44">POSITION</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {submittedResultCandidates.map((item) => {
                            const rowPosition: '' | OfficialPositionKey =
                              firstId === item.participant.id
                                ? 'first'
                                : secondId === item.participant.id
                                  ? 'second'
                                  : thirdId === item.participant.id
                                    ? 'third'
                                    : '';
                            return (
                              <tr key={item.participant.id} className="bg-white hover:bg-slate-50">
                                <td className="py-2.5 px-4 font-semibold text-orange-800">
                                  {item.positionLabel}
                                </td>
                                <td className="py-2.5 px-4 font-mono-num font-bold text-slate-950">
                                  {formatChestNo(item.participant.chestNo)}
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900">
                                  {item.participant.studentName}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">
                                  {item.participant.fatherName || '—'}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">
                                  {item.participant.schoolName}
                                </td>
                                <td className="py-2 px-4">
                                  <select
                                    value={rowPosition}
                                    disabled={savingResult}
                                    onChange={(e) =>
                                      handleOfficialRowPositionChange(
                                        item.participant.id,
                                        e.target.value as '' | OfficialPositionKey,
                                      )
                                    }
                                    aria-label={`Official position for ${item.participant.studentName}`}
                                    className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50"
                                  >
                                    <option value="">Select Position</option>
                                    {OFFICIAL_RESULT_POSITIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">{t.adminDashboard.resultsDuplicateGuard}</p>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {activeSubmittedResultRecord?.officialSaved && (
                      <button
                        type="button"
                        onClick={() => {
                          setCertGroupFilter(resGroup);
                          setCertGenderFilter(resGender);
                          setCertEventFilter(resEvent);
                          setSelectedCertKey(null);
                          setSection('certificates');
                        }}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-orange-800 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Award className="w-4 h-4 shrink-0" />
                        <span>Open Event Certificates</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingResult || submittedResultCandidates.length === 0}
                      onClick={() => void handleSaveResult()}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{savingResult ? 'Saving...' : 'Save Official Result'}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Official Result Sheet Table */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:border-0 print:rounded-none print:overflow-visible">
                {/* Print-only official sheet header */}
                <div className="hidden print:block pb-4 mb-4 border-b-2 border-slate-800 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    {t.brandName}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-950 uppercase">
                    Official Result Sheet
                  </h2>
                  <p className="mt-1 text-sm font-medium text-slate-800">
                    Primary School Sports {certYear.trim() || '2026'} &bull; Official 1st, 2nd &amp;
                    3rd Position Holders
                  </p>
                </div>

                <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                  <h3 className="text-base font-semibold text-slate-900">Official Result Sheet</h3>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={certificateRecords.length === 0}
                      onClick={handleExportResultSheetPdf}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={certificateRecords.length === 0}
                      onClick={handlePrintResultSheet}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-4 h-4 shrink-0" />
                      <span>Print Result Sheet</span>
                    </button>
                  </div>
                </div>
                {certificateRecords.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500">
                    No official results saved yet. Select 1st, 2nd, and 3rd positions above and save
                    to populate the Result Sheet.
                  </div>
                ) : (
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full text-left border-collapse min-w-[900px] print:min-w-0">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                          <th className="py-3 px-4 w-16">SL NO</th>
                          <th className="py-3 px-4 w-28">CHEST NO.</th>
                          <th className="py-3 px-4">PARTICIPANT&apos;S NAME</th>
                          <th className="py-3 px-4">FATHER&apos;S NAME</th>
                          <th className="py-3 px-4">SCHOOL NAME</th>
                          <th className="py-3 px-4">GROUP</th>
                          <th className="py-3 px-4">BOYS/GIRLS</th>
                          <th className="py-3 px-4">EVENT</th>
                          <th className="py-3 px-4">POSITION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {certificateRecords.map((row, idx) => (
                          <tr key={row.key} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono-num text-xs text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4 font-mono-num font-bold text-slate-950">
                              {formatChestNo(row.chestNo)}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {row.studentName}
                            </td>
                            <td className="py-3 px-4 text-slate-700">{row.fatherName || '—'}</td>
                            <td className="py-3 px-4 text-slate-700">{row.schoolName}</td>
                            <td className="py-3 px-4 font-mono-num text-slate-700">{row.group}</td>
                            <td className="py-3 px-4 text-slate-700">
                              {row.gender === 'boys' ? 'Boys' : 'Girls'}
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              {SPORTS_EVENTS[row.eventId]?.nameEn ?? row.eventId}
                            </td>
                            <td className="py-3 px-4 font-semibold text-orange-700">
                              {row.position}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Print-only official signature block */}
                <div className="hidden print:flex justify-between items-end pt-14 px-2 text-xs text-slate-700">
                  <div className="text-center">
                    <div className="w-52 border-t border-slate-600 pt-1">
                      Result Committee / Judge Signature
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="w-52 border-t border-slate-600 pt-1">
                      Convener / Secretary Signature
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* CERTIFICATE RECORDS & OFFICIAL LANDSCAPE A4 CERTIFICATE FORMAT */}
          {section === 'certificates' && (
            <div className="space-y-6 print:space-y-0">
              {/* Ensure browser print dialog always defaults to Landscape A4 in Certificate Records */}
              <style media="print">{'@page { size: A4 landscape; margin: 0; }'}</style>

              {/* Eligible Certificate Holders Table, Settings & Event-wise Sync (Screen Only) */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:hidden">
                <div className="p-6 border-b border-slate-200 space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <h2 className="text-xl font-semibold text-slate-900">
                        {t.adminDashboard.certificatesAdminTitle}
                      </h2>
                      <p className="text-sm text-slate-600 max-w-2xl">
                        Automatically synchronized with Official Results saved in Result Management.
                        Admin can update Year, Date, and Venue anytime; all student, event, and
                        position fields auto-fill in Landscape A4 format.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowCertTemplateEditor((prev) => !prev)}
                        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                          showCertTemplateEditor
                            ? 'bg-orange-600 text-white border-orange-600 hover:bg-orange-500'
                            : 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100'
                        }`}
                      >
                        <Pencil className="w-4 h-4 shrink-0" />
                        <span>
                          {showCertTemplateEditor ? 'Hide Template Editor' : 'Edit Template'}
                        </span>
                        {hasUnsavedCertTemplate && !showCertTemplateEditor && (
                          <span
                            className="w-2 h-2 rounded-full bg-orange-600"
                            aria-label="Unsaved template changes"
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={filteredCertificateRecords.length === 0}
                        onClick={() => handleDownloadCertificatesPdf('all')}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                          {certGroupFilter !== 'all' ||
                          certGenderFilter !== 'all' ||
                          certEventFilter !== 'all'
                            ? `Download Event PDF (${filteredCertificateRecords.length})`
                            : `Download All PDF (${filteredCertificateRecords.length})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={filteredCertificateRecords.length === 0}
                        onClick={() => triggerCertificatePrint('all')}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Printer className="w-4 h-4 shrink-0" />
                        <span>
                          {certGroupFilter !== 'all' ||
                          certGenderFilter !== 'all' ||
                          certEventFilter !== 'all'
                            ? `Print Event Certificates (${filteredCertificateRecords.length})`
                            : `Print Final Certificates (${filteredCertificateRecords.length})`}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Certificate Settings Form (Admin Can Change Anytime) */}
                  <form
                    onSubmit={(e) => void handleSaveCertificateSettings(e)}
                    className="pt-4 border-t border-slate-200 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Certificate Details (Editable Anytime)
                      </p>
                      <span className="text-xs text-slate-500">
                        {savedCertConfig.exists && !hasUnsavedCertConfig
                          ? `Saved (${savedCertConfig.year}) · Edit anytime`
                          : 'Unsaved changes — click Save Settings'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                      <div className="lg:col-span-2">
                        <label
                          htmlFor="cert-year-input"
                          className="block text-xs font-medium text-slate-600 mb-1.5"
                        >
                          Year
                        </label>
                        <input
                          id="cert-year-input"
                          type="text"
                          required
                          minLength={4}
                          maxLength={16}
                          value={certYear}
                          onChange={(e) => setCertYear(e.target.value)}
                          placeholder="2026"
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm font-mono-num bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>

                      <div className="lg:col-span-3">
                        <label
                          htmlFor="cert-date-input"
                          className="block text-xs font-medium text-slate-600 mb-1.5"
                        >
                          Competition Date
                        </label>
                        <input
                          id="cert-date-input"
                          type="text"
                          maxLength={64}
                          value={certDate}
                          onChange={(e) => setCertDate(e.target.value)}
                          placeholder="e.g. 15/01/2026"
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>

                      <div className="lg:col-span-4">
                        <label
                          htmlFor="cert-venue-input"
                          className="block text-xs font-medium text-slate-600 mb-1.5"
                        >
                          Competition Venue
                        </label>
                        <input
                          id="cert-venue-input"
                          type="text"
                          maxLength={160}
                          value={certVenue}
                          onChange={(e) => setCertVenue(e.target.value)}
                          placeholder="e.g. Bhangamora Primary School Ground"
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>

                      <div className="lg:col-span-3">
                        <button
                          type="submit"
                          disabled={savingCertConfig}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Check className="w-4 h-4 shrink-0" />
                          <span>{savingCertConfig ? 'Saving...' : 'Save Settings'}</span>
                        </button>
                      </div>
                    </div>
                  </form>

                  {/* Event-wise Certificate Filter (Synchronized from Result Management) */}
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Event-wise Certificates (Synced from Result Tab)
                      </p>
                      {(certGroupFilter !== 'all' ||
                        certGenderFilter !== 'all' ||
                        certEventFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setCertGroupFilter('all');
                            setCertGenderFilter('all');
                            setCertEventFilter('all');
                            setSelectedCertKey(null);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Show All Events</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={certGroupFilter}
                        onChange={(e) => {
                          const nextGroup = e.target.value as 'all' | AgeGroup;
                          setCertGroupFilter(nextGroup);
                          if (
                            nextGroup !== 'all' &&
                            certEventFilter !== 'all' &&
                            !getGroupDefinition(nextGroup).events.includes(certEventFilter)
                          ) {
                            setCertEventFilter('all');
                          }
                          setSelectedCertKey(null);
                        }}
                        aria-label="Filter certificates by group"
                        className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        <option value="all">All Groups</option>
                        {ALL_GROUPS.map((g) => (
                          <option key={g} value={g}>
                            {getGroupDefinition(g).labelEn}
                          </option>
                        ))}
                      </select>

                      <select
                        value={certGenderFilter}
                        onChange={(e) => {
                          setCertGenderFilter(e.target.value as 'all' | Gender);
                          setSelectedCertKey(null);
                        }}
                        aria-label="Filter certificates by boys or girls"
                        className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        <option value="all">Boys & Girls</option>
                        <option value="boys">Boys</option>
                        <option value="girls">Girls</option>
                      </select>

                      <select
                        value={certEventFilter}
                        onChange={(e) => {
                          setCertEventFilter(e.target.value as 'all' | EventId);
                          setSelectedCertKey(null);
                        }}
                        aria-label="Filter certificates by event"
                        className="w-full px-3 py-2.5 min-h-[42px] text-sm bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        <option value="all">All Events</option>
                        {(certGroupFilter === 'all'
                          ? allEventIds
                          : getGroupDefinition(certGroupFilter).events
                        ).map((evId) => (
                          <option key={evId} value={evId}>
                            {SPORTS_EVENTS[evId].nameEn}
                          </option>
                        ))}
                      </select>
                    </div>

                    {officialSavedEventSummaries.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCertGroupFilter('all');
                            setCertGenderFilter('all');
                            setCertEventFilter('all');
                            setSelectedCertKey(null);
                          }}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            certGroupFilter === 'all' &&
                            certGenderFilter === 'all' &&
                            certEventFilter === 'all'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          All Saved Events ({certificateRecords.length})
                        </button>
                        {officialSavedEventSummaries.map((item) => {
                          const isSelectedEvent =
                            certGroupFilter === item.group &&
                            certGenderFilter === item.gender &&
                            certEventFilter === item.eventId;
                          return (
                            <button
                              key={`${item.group}_${item.gender}_${item.eventId}`}
                              type="button"
                              onClick={() => {
                                setCertGroupFilter(item.group);
                                setCertGenderFilter(item.gender);
                                setCertEventFilter(item.eventId);
                                setSelectedCertKey(null);
                              }}
                              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                                isSelectedEvent
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              Group {item.group} · {item.gender === 'boys' ? 'Boys' : 'Girls'} ·{' '}
                              {SPORTS_EVENTS[item.eventId]?.nameEn ?? item.eventId} ({item.count})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {certificateRecords.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500 max-w-lg mx-auto">
                    No official winners saved yet. Save 1st, 2nd, or 3rd positions in Result
                    Management to auto-sync final certificates here for event-wise Landscape A4
                    printing.
                  </div>
                ) : filteredCertificateRecords.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500 max-w-lg mx-auto">
                    No saved official winners match the selected Group / Category / Event filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1000px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700">
                          <th className="py-3 px-4 w-14">SL NO</th>
                          <th className="py-3 px-4 w-24">CHEST NO.</th>
                          <th className="py-3 px-4">PARTICIPANT&apos;S NAME</th>
                          <th className="py-3 px-4">FATHER&apos;S NAME</th>
                          <th className="py-3 px-4">CLASS</th>
                          <th className="py-3 px-4">SCHOOL NAME</th>
                          <th className="py-3 px-4">GROUP</th>
                          <th className="py-3 px-4">BOYS/GIRLS</th>
                          <th className="py-3 px-4">EVENT</th>
                          <th className="py-3 px-4">POSITION</th>
                          <th className="py-3 px-4 text-right">CERTIFICATE</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredCertificateRecords.map((row, idx) => {
                          const isSelected = activeCertificateRecord?.key === row.key;
                          return (
                            <tr
                              key={row.key}
                              className={isSelected ? 'bg-amber-50/70' : 'hover:bg-slate-50'}
                            >
                              <td className="py-3 px-4 font-mono-num text-xs text-slate-500">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-4 font-mono-num font-bold text-slate-950">
                                {formatChestNo(row.chestNo)}
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-900">
                                {row.studentName}
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                {row.fatherName || '—'}
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                {row.studentClass || '—'}
                              </td>
                              <td className="py-3 px-4 text-slate-700">{row.schoolName}</td>
                              <td className="py-3 px-4 font-mono-num text-slate-700">
                                {row.group}
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                {row.gender === 'boys' ? 'Boys' : 'Girls'}
                              </td>
                              <td className="py-3 px-4 text-slate-700">
                                {SPORTS_EVENTS[row.eventId]?.nameEn ?? row.eventId}
                              </td>
                              <td className="py-3 px-4 font-semibold text-amber-800">
                                {row.position}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCertKey(row.key);
                                    certPreviewRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                    isSelected
                                      ? 'bg-slate-900 text-white border-slate-900'
                                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  <Award className="w-3.5 h-3.5 shrink-0" />
                                  <span>{isSelected ? 'Selected' : 'Preview'}</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Certificate Template Editor Panel (Screen Only) */}
              {showCertTemplateEditor && (
                <CertificateTemplateEditor
                  value={certTemplate}
                  hasUnsavedChanges={hasUnsavedCertTemplate}
                  saving={savingCertTemplate}
                  onChange={setCertTemplate}
                  onSave={handleSaveCertificateTemplate}
                  onResetDefaults={handleResetCertificateTemplate}
                  onClose={() => setShowCertTemplateEditor(false)}
                />
              )}

              {/* Live Template Preview when editing template before any winners are saved */}
              {showCertTemplateEditor && !activeCertificateRecord && (
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:hidden">
                  <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                    <h3 className="text-base font-semibold text-slate-900">
                      Live Certificate Template Preview (Landscape A4)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Previewing your customized template layout. Student, event, and position
                      fields fill automatically once official results are saved.
                    </p>
                  </div>
                  <div className="p-4 sm:p-6 lg:p-8 bg-slate-100/70 overflow-x-auto">
                    <CertificateSheet
                      record={null}
                      venue={certVenue}
                      eventDate={certDate}
                      year={certYear.trim() || '2026'}
                      template={certTemplate}
                    />
                  </div>
                </section>
              )}

              {/* Official Landscape A4 Final Certificate Preview (Only Shown for Saved Winners) */}
              {activeCertificateRecord && (
                <section
                  ref={certPreviewRef}
                  className={`bg-white border border-slate-200 rounded-xl overflow-hidden print:border-0 print:rounded-none print:bg-white ${
                    printCertMode === 'all' ? 'print:hidden' : ''
                  }`}
                >
                  <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900">
                        Final Certificate Preview (Landscape A4)
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 truncate">
                        Chest #{formatChestNo(activeCertificateRecord.chestNo)} ·{' '}
                        {activeCertificateRecord.studentName} · Group{' '}
                        {activeCertificateRecord.group} (
                        {activeCertificateRecord.gender === 'boys' ? 'Boys' : 'Girls'}) ·{' '}
                        {SPORTS_EVENTS[activeCertificateRecord.eventId]?.nameEn ??
                          activeCertificateRecord.eventId}{' '}
                        · {activeCertificateRecord.position} Position
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadCertificatesPdf('single')}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerCertificatePrint('single')}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Printer className="w-4 h-4 shrink-0" />
                        <span>Print Final Certificate</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-4 sm:p-6 lg:p-8 bg-slate-100/70 overflow-x-auto print:p-0 print:bg-white print:overflow-visible">
                    <CertificateSheet
                      record={activeCertificateRecord}
                      venue={certVenue}
                      eventDate={certDate}
                      year={certYear.trim() || '2026'}
                      template={certTemplate}
                    />
                  </div>
                </section>
              )}

              {/* Print-All / Event-wise Batch Container (One Certificate Per Landscape A4 Page) */}
              {printCertMode === 'all' && filteredCertificateRecords.length > 0 && (
                <div className="hidden print:block">
                  {filteredCertificateRecords.map((rec) => (
                    <div key={rec.key} className="certificate-print-page">
                      <CertificateSheet
                        record={rec}
                        venue={certVenue}
                        eventDate={certDate}
                        year={certYear.trim() || '2026'}
                        template={certTemplate}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ADMIN PANEL TAB — Protected exclusively by Admin Panel Password */}
          {section === 'admin-panel' &&
            (adminPanelUnlocked ? (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        <strong>Admin Panel Unlocked</strong> via Password
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!adminPanelEnvManaged && (
                        <button
                          type="button"
                          onClick={() => setShowChangePanelPwd((prev) => !prev)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
                        >
                          <span>{showChangePanelPwd ? 'Cancel' : 'Change Panel Password'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={lockingAdminPanel}
                        onClick={() => void handleLockAdminPanel()}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{lockingAdminPanel ? 'Locking...' : 'Lock Admin Panel'}</span>
                      </button>
                    </div>
                  </div>

                  {showChangePanelPwd && !adminPanelEnvManaged && (
                    <form
                      onSubmit={(e) => void handleChangeAdminPanelPassword(e)}
                      className="pt-3 border-t border-emerald-200 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
                    >
                      <input
                        type="password"
                        required
                        value={currentPanelPwd}
                        onChange={(e) => setCurrentPanelPwd(e.target.value)}
                        placeholder="Current password"
                        className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                      />
                      <input
                        type="password"
                        required
                        value={newPanelPwd}
                        onChange={(e) => setNewPanelPwd(e.target.value)}
                        placeholder="New password (min 6)"
                        className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                      />
                      <input
                        type="password"
                        required
                        value={confirmNewPanelPwd}
                        onChange={(e) => setConfirmNewPanelPwd(e.target.value)}
                        placeholder="Confirm new password"
                        className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                      />
                      <button
                        type="submit"
                        disabled={savingPanelPwd}
                        className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        {savingPanelPwd ? 'Updating...' : 'Update Password'}
                      </button>
                    </form>
                  )}
                </div>

                <AdminPanelSection
                  uid={user.uid}
                  adminPanelLockToken={adminPanelLockToken}
                  onFeedback={setFeedback}
                />
              </div>
            ) : (
              <AdminPanelPasswordGate
                onUnlocked={(token, expiresAt, envManaged) => {
                  setAdminPanelLockToken(token);
                  setAdminPanelLockExpiresAt(expiresAt);
                  setAdminPanelEnvManaged(envManaged);
                }}
                onFeedback={setFeedback}
              />
            ))}
        </main>
      </div>

      {/* ADD PARTICIPANT MODAL */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-participant-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 id="add-participant-title" className="text-base font-semibold">
                Add Participant (Automatic Chest No.)
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAddParticipantSubmit(e)} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                New students are queued under their School so all students of the same school
                receive consecutive Chest Numbers together once you run School-wise Chest Number
                Generation. If this student already has a permanent Chest Number in this school, it
                will be reused immediately.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SCHOOL NAME
                </label>
                <select
                  required
                  value={addForm.schoolName}
                  onChange={(e) => setAddForm((prev) => ({ ...prev, schoolName: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {GP_SCHOOLS.map((school) => (
                    <option key={school.udiseCode} value={school.name}>
                      {school.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PARTICIPANT&apos;S NAME
                  </label>
                  <input
                    required
                    type="text"
                    value={addForm.studentName}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, studentName: e.target.value }))
                    }
                    placeholder="Full name"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FATHER&apos;S NAME
                  </label>
                  <input
                    required
                    type="text"
                    value={addForm.fatherName}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, fatherName: e.target.value }))
                    }
                    placeholder="Father's name"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    D.O.B (DD/MM/YYYY)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={addForm.dob}
                    onChange={(e) =>
                      setAddForm((prev) => ({
                        ...prev,
                        dob: formatDobInput(e.target.value, prev.dob),
                      }))
                    }
                    placeholder="DD/MM/YYYY"
                    className="w-full px-2.5 py-2 text-xs font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CLASS</label>
                  <select
                    value={addForm.studentClass}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, studentClass: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">—</option>
                    <option value="PP">PP</option>
                    <option value="I">I</option>
                    <option value="II">II</option>
                    <option value="III">III</option>
                    <option value="IV">IV</option>
                    <option value="V">V</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    BOYS/GIRLS
                  </label>
                  <select
                    value={addForm.gender}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, gender: e.target.value as Gender }))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="boys">BOYS</option>
                    <option value="girls">GIRLS</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GROUP</label>
                  <select
                    value={addForm.group}
                    onChange={(e) => {
                      const nextGroup = e.target.value as AgeGroup;
                      const allowed = getGroupDefinition(nextGroup).events;
                      setAddForm((prev) => ({
                        ...prev,
                        group: nextGroup,
                        event: allowed.includes(prev.event) ? prev.event : allowed[0],
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {ALL_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {getGroupDefinition(g).labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">EVENT</label>
                  <select
                    value={addForm.event}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, event: e.target.value as EventId }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {getGroupDefinition(addForm.group).events.map((evId) => (
                      <option key={evId} value={evId}>
                        {SPORTS_EVENTS[evId].nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="px-4 py-2 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-lg"
                >
                  {savingAdd ? 'Saving...' : 'Save Participant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PARTICIPANT MODAL (RETAINS ORIGINAL CHEST NO.) */}
      {editingParticipant && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-participant-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 id="edit-participant-title" className="text-base font-semibold">
                Edit Participant Record
              </h3>
              <button
                type="button"
                onClick={() => setEditingParticipant(null)}
                aria-label="Close modal"
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleEditParticipantSubmit(e)} className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-lg">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {editingParticipant.chestNo > 0
                      ? 'CHEST NO. (Permanent)'
                      : 'CHEST NO. (Assigned School-wise)'}
                  </span>
                </div>
                <span className="font-mono-num text-base font-bold text-slate-950">
                  {formatChestNo(editingParticipant.chestNo)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SCHOOL NAME
                </label>
                <select
                  required
                  value={editForm.schoolName}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, schoolName: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {GP_SCHOOLS.map((school) => (
                    <option key={school.udiseCode} value={school.name}>
                      {school.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PARTICIPANT&apos;S NAME
                  </label>
                  <input
                    required
                    type="text"
                    value={editForm.studentName}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, studentName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FATHER&apos;S NAME
                  </label>
                  <input
                    required
                    type="text"
                    value={editForm.fatherName}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, fatherName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    D.O.B (DD/MM/YYYY)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={editForm.dob}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        dob: formatDobInput(e.target.value, prev.dob),
                      }))
                    }
                    placeholder="DD/MM/YYYY"
                    className="w-full px-2.5 py-2 text-xs font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CLASS</label>
                  <select
                    value={editForm.studentClass}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, studentClass: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">—</option>
                    <option value="PP">PP</option>
                    <option value="I">I</option>
                    <option value="II">II</option>
                    <option value="III">III</option>
                    <option value="IV">IV</option>
                    <option value="V">V</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    BOYS/GIRLS
                  </label>
                  <select
                    value={editForm.gender}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, gender: e.target.value as Gender }))
                    }
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="boys">BOYS</option>
                    <option value="girls">GIRLS</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GROUP</label>
                  <select
                    value={editForm.group}
                    onChange={(e) => {
                      const nextGroup = e.target.value as AgeGroup;
                      const allowed = getGroupDefinition(nextGroup).events;
                      setEditForm((prev) => ({
                        ...prev,
                        group: nextGroup,
                        event: allowed.includes(prev.event) ? prev.event : allowed[0],
                      }));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {ALL_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {getGroupDefinition(g).labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">EVENT</label>
                  <select
                    value={editForm.event}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, event: e.target.value as EventId }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {getGroupDefinition(editForm.group).events.map((evId) => (
                      <option key={evId} value={evId}>
                        {SPORTS_EVENTS[evId].nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingParticipant(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingParticipant && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-participant-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 id="delete-participant-title" className="text-base font-semibold text-slate-900">
              Delete Participant Entry?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {deletingParticipant.chestNo > 0 ? (
                participants.some(
                  (p) =>
                    p.id !== deletingParticipant.id &&
                    p.studentKey === deletingParticipant.studentKey,
                ) ? (
                  <>
                    Remove this event entry for <strong>{deletingParticipant.studentName}</strong>{' '}
                    (Chest No.{' '}
                    <strong className="font-mono-num">{deletingParticipant.chestNo}</strong>)? This
                    student still has another event entry, so Chest No.{' '}
                    {deletingParticipant.chestNo} will remain unchanged.
                  </>
                ) : (
                  <>
                    Remove <strong>{deletingParticipant.studentName}</strong> (Chest No.{' '}
                    <strong className="font-mono-num">{deletingParticipant.chestNo}</strong>) from{' '}
                    {deletingParticipant.schoolName}? Remaining Chest Numbers will automatically
                    reschedule in consecutive school-wise order so there are no gaps.
                  </>
                )
              ) : (
                <>
                  Remove pending entry for <strong>{deletingParticipant.studentName}</strong> from{' '}
                  {deletingParticipant.schoolName}?
                </>
              )}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingParticipant(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-600 disabled:opacity-50 rounded-lg"
              >
                {deletingBusy ? 'Deleting...' : 'Delete Entry'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCHOOL-WISE CONSECUTIVE CHEST NUMBER GENERATION MODAL */}
      {showGenerateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="generate-chest-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 id="generate-chest-title" className="text-base font-semibold">
                Generate School-wise Consecutive Chest Numbers
              </h3>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                aria-label="Close modal"
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-sm text-slate-600 leading-relaxed">
                Chest Numbers are assigned serially one complete school at a time (in official
                School SL order 01–17). Once a school finishes, the next school starts immediately
                with the next Chest Number. Existing permanent Chest Numbers never change.
              </p>

              {pendingBySchool.length === 0 ? (
                <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg text-center text-sm text-slate-600">
                  All registered participants already have permanent Chest Numbers assigned.
                </div>
              ) : (
                <>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-72 overflow-y-auto">
                    {pendingBySchool.map((item) => (
                      <div
                        key={item.schoolName}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-mono-num text-xs text-slate-400 mr-2">
                            {item.sl <= 17 ? String(item.sl).padStart(2, '0') : '—'}
                          </span>
                          <span className="font-medium text-slate-900">{item.schoolName}</span>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.uniqueStudents} unique student
                            {item.uniqueStudents > 1 ? 's' : ''} · {item.entryCount} event entr
                            {item.entryCount > 1 ? 'ies' : 'y'} pending
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={generatingTarget !== null}
                          onClick={() => void handleGenerateSchoolWise(item.schoolName)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
                        >
                          {generatingTarget === item.schoolName
                            ? 'Generating...'
                            : 'Generate This School'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowGenerateModal(false)}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={generatingTarget !== null}
                      onClick={() => void handleGenerateSchoolWise()}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-lg"
                    >
                      <Hash className="w-4 h-4 shrink-0" />
                      <span>
                        {generatingTarget === 'ALL'
                          ? 'Generating School-wise...'
                          : `Generate All Pending Schools (${pendingBySchool.length})`}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
