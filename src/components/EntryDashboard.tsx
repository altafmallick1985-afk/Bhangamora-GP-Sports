import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Lock,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { ALL_GROUPS, getGroupDefinition, SPORTS_EVENTS } from '../data/events';
import { GP_SCHOOLS, type SchoolInfo } from '../data/schools';
import { useLanguage } from '../context/LanguageContext';
import {
  loadSchoolPortalState,
  type SchoolEntryReceiptRecord,
} from '../lib/accessControl';
import { submitSchoolPortalEntries } from '../lib/chestNumber';
import { formatDobDisplay, formatDobInput } from '../lib/dateFormat';
import { triggerPrintWithPdfFallback } from '../lib/printSheetPdf';
import { downloadSchoolEntryPdf } from '../lib/schoolEntryPdf';
import type { AgeGroup, AppRoute, EventId, Gender } from '../types/sports';

interface EntryDashboardProps {
  onNavigate: (route: AppRoute) => void;
  authenticatedSchool?: SchoolInfo;
  schoolTokenId?: string;
  onLogoutSchool?: () => void;
}

interface SheetRow {
  id: number;
  participantName: string;
  fatherName: string;
  dob: string;
  studentClass: string;
  gender: Gender;
  group: AgeGroup;
  event: EventId;
}

const INITIAL_ROWS: SheetRow[] = [
  {
    id: 1,
    participantName: '',
    fatherName: '',
    dob: '',
    studentClass: '',
    gender: 'boys',
    group: 'A',
    event: '75m',
  },
];

const DRAFT_STORAGE_PREFIX = 'bhangamora_school_entry_draft_';

const ALL_GENDERS: Gender[] = ['boys', 'girls'];

function makeSlotKey(gender: Gender, group: AgeGroup, event: EventId): string {
  return `${group}|${gender}|${event}`;
}

function findFirstAvailableSlot(
  existingRows: SheetRow[],
  preferredGender?: Gender,
  preferredGroup?: AgeGroup,
): { gender: Gender; group: AgeGroup; event: EventId } | null {
  const taken = new Set(existingRows.map((r) => makeSlotKey(r.gender, r.group, r.event)));

  // First try within the preferred gender + group if provided
  if (preferredGender && preferredGroup) {
    for (const ev of getGroupDefinition(preferredGroup).events) {
      if (!taken.has(makeSlotKey(preferredGender, preferredGroup, ev))) {
        return { gender: preferredGender, group: preferredGroup, event: ev };
      }
    }
  }

  // Otherwise find the first free slot across all groups & categories
  for (const gender of ALL_GENDERS) {
    for (const group of ALL_GROUPS) {
      for (const ev of getGroupDefinition(group).events) {
        if (!taken.has(makeSlotKey(gender, group, ev))) {
          return { gender, group, event: ev };
        }
      }
    }
  }

  return null;
}

function loadDraftFromStorage(udiseCode: string): SheetRow[] | null {
  try {
    const saved = window.localStorage.getItem(DRAFT_STORAGE_PREFIX + udiseCode);
    if (saved) {
      const parsed = JSON.parse(saved) as SheetRow[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((r, idx) => ({
          ...r,
          id: typeof r.id === 'number' ? r.id : idx + 1,
          dob: formatDobDisplay(r.dob ?? ''),
        }));
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function receiptToSheetRows(receipt: SchoolEntryReceiptRecord): SheetRow[] {
  return receipt.entries.map((entry, idx) => ({
    id: idx + 1,
    participantName: entry.participantName,
    fatherName: entry.fatherName,
    dob: formatDobDisplay(entry.dob ?? ''),
    studentClass: entry.studentClass,
    gender: entry.gender,
    group: entry.group,
    event: entry.event,
  }));
}

export function EntryDashboard({
  onNavigate,
  authenticatedSchool,
  schoolTokenId,
  onLogoutSchool,
}: EntryDashboardProps) {
  const { t } = useLanguage();
  const [selectedSchoolName, setSelectedSchoolName] = useState(authenticatedSchool?.name ?? '');
  const [rows, setRows] = useState<SheetRow[]>(INITIAL_ROWS);
  const [submitting, setSubmitting] = useState(false);
  const [loadingPortalState, setLoadingPortalState] = useState(Boolean(authenticatedSchool));
  const [refreshingState, setRefreshingState] = useState(false);
  const [entryLocked, setEntryLocked] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<SchoolEntryReceiptRecord | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedSchool =
    authenticatedSchool ?? GP_SCHOOLS.find((s) => s.name === selectedSchoolName);
  const schoolName = selectedSchool?.name ?? '';
  const udiseCode = selectedSchool?.udiseCode ?? '';

  const syncPortalState = useCallback(
    async (
      school: SchoolInfo,
      tokenId: string | undefined,
      options?: { isManualRefresh?: boolean },
    ) => {
      if (options?.isManualRefresh) {
        setRefreshingState(true);
      } else {
        setLoadingPortalState(true);
      }

      try {
        const portalState = await loadSchoolPortalState(school.udiseCode, tokenId ?? '');
        setEntryLocked(portalState.entryLocked);
        setSubmittedReceipt(portalState.receipt);

        if (portalState.entryLocked) {
          if (options?.isManualRefresh) {
            setStatusMessage({
              tone: 'info',
              text: `Entry for ${school.name} is still locked. Ask the Admin to click "Unlock Entry" in the Admin Panel if updates are needed.`,
            });
          }
          return;
        }

        // Unlocked: load saved draft if present, otherwise pre-fill last submitted entries for easy updating
        const draftRows = loadDraftFromStorage(school.udiseCode);
        if (draftRows) {
          setRows(draftRows);
          setStatusMessage({
            tone: options?.isManualRefresh ? 'success' : 'info',
            text: options?.isManualRefresh
              ? `Entry unlocked by Admin for ${school.name}! Loaded your saved draft.`
              : `Loaded saved draft for ${school.name}.`,
          });
        } else if (portalState.receipt && portalState.receipt.entries.length > 0) {
          setRows(receiptToSheetRows(portalState.receipt));
          setStatusMessage({
            tone: options?.isManualRefresh ? 'success' : 'info',
            text: `Entry is unlocked by Admin for ${school.name}. Your previously submitted ${portalState.receipt.entries.length} entr${portalState.receipt.entries.length === 1 ? 'y is' : 'ies are'} loaded for update.`,
          });
        } else {
          setRows(INITIAL_ROWS);
          if (options?.isManualRefresh) {
            setStatusMessage({
              tone: 'success',
              text: `Entry is unlocked for ${school.name}. You can enter participants now.`,
            });
          }
        }
      } finally {
        setLoadingPortalState(false);
        setRefreshingState(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!authenticatedSchool) {
      setLoadingPortalState(false);
      setEntryLocked(false);
      setSubmittedReceipt(null);
      return;
    }
    setSelectedSchoolName(authenticatedSchool.name);
    void syncPortalState(authenticatedSchool, schoolTokenId);
  }, [authenticatedSchool, schoolTokenId, syncPortalState]);

  const handleSchoolSelect = (nextSchoolName: string) => {
    setSelectedSchoolName(nextSchoolName);
    setStatusMessage(null);
    const school = GP_SCHOOLS.find((s) => s.name === nextSchoolName);
    if (!school) {
      setRows(INITIAL_ROWS);
      return;
    }
    const draftRows = loadDraftFromStorage(school.udiseCode);
    if (draftRows) {
      setRows(draftRows);
      setStatusMessage({
        tone: 'info',
        text: `Loaded saved draft for ${school.name}.`,
      });
      return;
    }
    setRows(INITIAL_ROWS);
  };

  const handleRowChange = <K extends keyof SheetRow>(
    id: number,
    field: K,
    value: SheetRow[K],
  ) => {
    if (entryLocked) return;
    const currentRow = rows.find((r) => r.id === id);
    if (!currentRow) return;

    if (field === 'group' || field === 'gender' || field === 'event') {
      const otherRows = rows.filter((r) => r.id !== id);
      const otherTaken = new Set(
        otherRows.map((r) => makeSlotKey(r.gender, r.group, r.event)),
      );

      if (field === 'group' || field === 'gender') {
        const nextGroup = field === 'group' ? (value as AgeGroup) : currentRow.group;
        const nextGender = field === 'gender' ? (value as Gender) : currentRow.gender;
        const allowedEvents = getGroupDefinition(nextGroup).events;
        const genderLabel = nextGender === 'boys' ? 'Boys' : 'Girls';

        const preferredEvent = allowedEvents.includes(currentRow.event)
          ? currentRow.event
          : allowedEvents[0];

        const nextEvent = !otherTaken.has(makeSlotKey(nextGender, nextGroup, preferredEvent))
          ? preferredEvent
          : allowedEvents.find((ev) => !otherTaken.has(makeSlotKey(nextGender, nextGroup, ev)));

        if (!nextEvent) {
          setStatusMessage({
            tone: 'error',
            text: `All events for Group ${nextGroup} (${genderLabel}) are already entered. Only 1 entry per event is allowed in the same group.`,
          });
          return;
        }

        setStatusMessage(null);
        setRows((prev) =>
          prev.map((row) =>
            row.id === id
              ? { ...row, group: nextGroup, gender: nextGender, event: nextEvent }
              : row,
          ),
        );
        return;
      }

      // field === 'event'
      const nextEvent = value as EventId;
      const conflictIdx = rows.findIndex(
        (r) =>
          r.id !== id &&
          r.group === currentRow.group &&
          r.gender === currentRow.gender &&
          r.event === nextEvent,
      );
      if (conflictIdx !== -1) {
        const genderLabel = currentRow.gender === 'boys' ? 'Boys' : 'Girls';
        const eventLabel = SPORTS_EVENTS[nextEvent]?.nameEn ?? nextEvent;
        setStatusMessage({
          tone: 'error',
          text: `Group ${currentRow.group} (${genderLabel}) – ${eventLabel} is already entered in Row ${conflictIdx + 1}. Only 1 entry per event is allowed in the same group.`,
        });
        return;
      }
      setStatusMessage(null);
    }

    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  };

  const addRow = () => {
    if (entryLocked) return;
    const lastRow = rows[rows.length - 1];
    const nextSlot = findFirstAvailableSlot(rows, lastRow?.gender, lastRow?.group);
    if (!nextSlot) {
      setStatusMessage({
        tone: 'error',
        text: 'All available Group (Boys/Girls) & Event slots for this school have already been added. Only 1 entry per event is allowed in each group.',
      });
      return;
    }

    setStatusMessage(null);
    setRows((prev) => {
      const nextId = prev.length > 0 ? Math.max(...prev.map((r) => r.id)) + 1 : 1;
      return [
        ...prev,
        {
          id: nextId,
          participantName: '',
          fatherName: '',
          dob: '',
          studentClass: '',
          gender: nextSlot.gender,
          group: nextSlot.group,
          event: nextSlot.event,
        },
      ];
    });
  };

  const removeRow = (id: number) => {
    if (entryLocked) return;
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const handleSaveDraft = () => {
    if (entryLocked) return;
    if (!selectedSchool) {
      setStatusMessage({
        tone: 'error',
        text: 'Please select a School Name before saving a draft.',
      });
      return;
    }
    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_PREFIX + selectedSchool.udiseCode,
        JSON.stringify(rows),
      );
    } catch {
      // Ignore storage quota errors
    }
    setStatusMessage({
      tone: 'success',
      text: `Draft saved for ${selectedSchool.name} (${rows.length} row${rows.length > 1 ? 's' : ''}). You can continue editing anytime before Final Submit.`,
    });
  };

  const handleFinalSubmit = async () => {
    if (entryLocked) {
      setStatusMessage({
        tone: 'error',
        text: 'This school entry is locked after Final Submit. Ask the Admin to unlock it in the Admin Panel before updating.',
      });
      return;
    }
    if (!selectedSchool) {
      setStatusMessage({
        tone: 'error',
        text: 'Please select a School Name before Final Submit.',
      });
      return;
    }
    if (!schoolTokenId) {
      setStatusMessage({
        tone: 'error',
        text: 'Your school login session has expired. Please log in again before Final Submit.',
      });
      return;
    }

    const filledRows = rows.filter(
      (r) => r.participantName.trim().length > 0 || r.fatherName.trim().length > 0,
    );
    if (filledRows.length === 0) {
      setStatusMessage({
        tone: 'error',
        text: 'Please enter at least one participant before Final Submit.',
      });
      return;
    }

    setSubmitting(true);
    setStatusMessage(null);
    try {
      const result = await submitSchoolPortalEntries({
        schoolName: selectedSchool.name,
        udiseCode: selectedSchool.udiseCode,
        schoolTokenId,
        previousReceipt: submittedReceipt,
        rows: filledRows.map((r) => ({
          rowId: r.id,
          participantName: r.participantName,
          fatherName: r.fatherName,
          dob: r.dob,
          studentClass: r.studentClass,
          gender: r.gender,
          group: r.group,
          event: r.event,
        })),
      });

      try {
        window.localStorage.removeItem(DRAFT_STORAGE_PREFIX + selectedSchool.udiseCode);
      } catch {
        // Ignore storage errors
      }
      setSubmittedReceipt(result.receipt);
      setEntryLocked(true);
      setStatusMessage({
        tone: 'success',
        text: `Final Submit successful! ${result.submittedCount} participant entr${result.submittedCount === 1 ? 'y' : 'ies'} for ${selectedSchool.name} have been submitted to the Admin Console and locked. You can download your submitted Entry PDF below.`,
      });
    } catch (err) {
      setStatusMessage({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to submit school entries. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadEntryPdf = () => {
    if (!submittedReceipt || submittedReceipt.entries.length === 0) return;
    downloadSchoolEntryPdf({
      schoolName: submittedReceipt.schoolName || schoolName,
      udiseCode: submittedReceipt.udiseCode || udiseCode,
      submissionId: submittedReceipt.submissionId,
      entries: submittedReceipt.entries,
    });
  };

  const handlePrintEntrySheet = () => {
    const entriesToPrint =
      submittedReceipt && submittedReceipt.entries.length > 0
        ? submittedReceipt.entries
        : rows
            .filter((r) => r.participantName.trim().length > 0 || r.fatherName.trim().length > 0)
            .map((r) => ({
              participantName: r.participantName.trim(),
              fatherName: r.fatherName.trim(),
              dob: r.dob.trim(),
              studentClass: r.studentClass.trim(),
              gender: r.gender,
              group: r.group,
              event: r.event,
            }));

    if (entriesToPrint.length === 0) {
      setStatusMessage({
        tone: 'error',
        text: 'No participant entries available to print yet.',
      });
      return;
    }

    const outcome = triggerPrintWithPdfFallback(() => {
      downloadSchoolEntryPdf({
        schoolName: submittedReceipt?.schoolName || schoolName || 'Primary School',
        udiseCode: submittedReceipt?.udiseCode || udiseCode || '',
        submissionId: submittedReceipt?.submissionId,
        entries: entriesToPrint,
      });
    });

    if (outcome === 'pdf_fallback') {
      setStatusMessage({
        tone: 'success',
        text: 'Direct print is restricted in this embedded preview, so your print-ready School Entry PDF has been downloaded automatically.',
      });
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 flex flex-col print:bg-white print:min-h-0">
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1 space-y-5 print:max-w-none print:p-0 print:space-y-0">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 min-h-[40px] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{t.entryLogin.backHome}</span>
          </button>

          {authenticatedSchool && onLogoutSchool && (
            <button
              type="button"
              onClick={onLogoutSchool}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout School</span>
            </button>
          )}
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`p-4 rounded-lg border text-sm print:hidden ${
              statusMessage.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : statusMessage.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Official School Entry Sheet */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print:border-0 print:rounded-none print:overflow-visible">
          {/* Print-only official header */}
          <div className="hidden print:block pb-4 mb-4 border-b-2 border-slate-800 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              BHANGAMORA GP SPORTS
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-950 uppercase">
              Primary School Sports – School Entry Sheet
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-800">
              {schoolName || 'Primary School'} {udiseCode ? `(U-DISE: ${udiseCode})` : ''}
            </p>
          </div>

          <div className="px-5 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wide">
              PRIMARY SCHOOL SPORTS – SCHOOL ENTRY
            </h1>
            {!loadingPortalState && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintEntrySheet}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-white bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Print Sheet</span>
                </button>
                {submittedReceipt && submittedReceipt.entries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadEntryPdf}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download Entry PDF</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-4 print:hidden">
            <div className="md:col-span-8">
              <label
                htmlFor="sheet-school-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                SCHOOL NAME
              </label>
              <select
                id="sheet-school-name"
                value={selectedSchoolName}
                disabled={Boolean(authenticatedSchool)}
                onChange={(e) => handleSchoolSelect(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:bg-slate-100 disabled:text-slate-800"
              >
                <option value="">— Select School Name (17 Schools) —</option>
                {GP_SCHOOLS.map((school) => (
                  <option key={school.udiseCode} value={school.name}>
                    {school.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="sheet-udise-code"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                U-DISE CODE
              </label>
              <input
                id="sheet-udise-code"
                type="text"
                readOnly
                value={udiseCode}
                placeholder="Auto-filled on school selection"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-mono-num text-slate-800 bg-slate-100 border border-slate-300 rounded-lg focus:outline-none"
              />
            </div>
          </div>

          {loadingPortalState ? (
            <div className="p-10 text-center text-sm text-slate-600">
              Checking school entry &amp; lock status...
            </div>
          ) : entryLocked ? (
            <>
              {/* Locked State Banner */}
              <div className="p-5 bg-amber-50 border-b border-amber-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Lock className="w-5 h-5 text-amber-800" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {submittedReceipt
                        ? 'Final Submit Completed — Entry Locked'
                        : 'Entry Locked by Admin'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-700 mt-0.5">
                      New entries and updates are disabled for{' '}
                      <span className="font-semibold text-slate-900">{schoolName}</span> until the
                      Admin unlocks this school in the Admin Panel.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {submittedReceipt && submittedReceipt.entries.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={handlePrintEntrySheet}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Printer className="w-4 h-4 shrink-0" />
                        <span>Print Entry Sheet</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadEntryPdf}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download Entry PDF</span>
                      </button>
                    </>
                  )}

                  {authenticatedSchool && (
                    <button
                      type="button"
                      disabled={refreshingState}
                      onClick={() =>
                        void syncPortalState(authenticatedSchool, schoolTokenId, {
                          isManualRefresh: true,
                        })
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${refreshingState ? 'animate-spin' : ''}`}
                      />
                      <span>{refreshingState ? 'Checking...' : 'Check Unlock Status'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Read-Only Submitted Entries Table */}
              {submittedReceipt && submittedReceipt.entries.length > 0 ? (
                <>
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full text-left border-collapse min-w-[1160px] print:min-w-0">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-800">
                          <th className="py-3 px-3 w-14 border-r border-slate-200">SL</th>
                          <th className="py-3 px-3 min-w-[170px] border-r border-slate-200">
                            PARTICIPANT&apos;S NAME
                          </th>
                          <th className="py-3 px-3 min-w-[170px] border-r border-slate-200">
                            FATHER&apos;S NAME
                          </th>
                          <th className="py-3 px-3 min-w-[125px] whitespace-nowrap border-r border-slate-200">
                            D.O.B
                          </th>
                          <th className="py-3 px-3 w-24 border-r border-slate-200">CLASS</th>
                          <th className="py-3 px-3 w-28 border-r border-slate-200">BOYS/GIRLS</th>
                          <th className="py-3 px-3 w-24 border-r border-slate-200">GROUP</th>
                          <th className="py-3 px-3 min-w-[150px] border-r border-slate-200">
                            EVENT
                          </th>
                          <th className="py-3 px-3 min-w-[170px] border-r border-slate-200">
                            SCHOOL NAME
                          </th>
                          <th className="py-3 px-3 min-w-[125px]">U-DISE CODE</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {submittedReceipt.entries.map((entry, idx) => (
                          <tr key={entry.slotDocId || idx} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600 border-r border-slate-200">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-900 border-r border-slate-200">
                              {entry.participantName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 border-r border-slate-200">
                              {entry.fatherName}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-slate-700 whitespace-nowrap border-r border-slate-200">
                              {entry.dob || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 border-r border-slate-200">
                              {entry.studentClass || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-xs font-semibold text-slate-800 border-r border-slate-200">
                              {entry.gender === 'boys' ? 'BOYS' : 'GIRLS'}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-800 border-r border-slate-200">
                              {entry.group}
                            </td>
                            <td className="py-2.5 px-3 text-slate-900 border-r border-slate-200">
                              {SPORTS_EVENTS[entry.event]?.nameEn ?? entry.event}
                            </td>
                            <td className="py-2.5 px-3 text-xs text-slate-600 bg-slate-50/70 border-r border-slate-200">
                              {submittedReceipt.schoolName || schoolName}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-xs text-slate-600 bg-slate-50/70">
                              {submittedReceipt.udiseCode || udiseCode}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Print-only signature block */}
                  <div className="hidden print:flex justify-between items-end pt-14 px-2 text-xs text-slate-700">
                    <div className="text-center">
                      <div className="w-52 border-t border-slate-600 pt-1">
                        Date &amp; School Seal
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="w-60 border-t border-slate-600 pt-1">
                        Signature of Head Teacher / Teacher-in-Charge
                      </div>
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                    <p className="text-xs sm:text-sm text-slate-700">
                      Total Submitted Entries:{' '}
                      <span className="font-mono-num font-bold text-slate-900">
                        {submittedReceipt.entries.length}
                      </span>{' '}
                      · Submission Ref:{' '}
                      <span className="font-mono-num text-slate-600">
                        {submittedReceipt.submissionId}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={handlePrintEntrySheet}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Printer className="w-4 h-4 shrink-0" />
                        <span>Print Entry Sheet</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadEntryPdf}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download Submitted Entry PDF</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-8 text-center text-sm text-slate-600">
                  No submitted entry record is stored yet for this school. Once the Admin unlocks
                  entry access, you will be able to enter and submit participants here.
                </div>
              )}
            </>
          ) : (
            <>
              <div className="px-5 py-3 bg-white border-b border-slate-200 text-xs sm:text-sm text-slate-700 print:hidden">
                Select the School Name once. Fill one row per event entry (maximum 1 entry per Event
                in each Group for Boys / Girls). After clicking{' '}
                <span className="font-semibold text-slate-900">Final Submit</span>, entry locks
                automatically until unlocked by the Admin, and you can download your Entry PDF.
              </div>

              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left border-collapse min-w-[1240px] print:min-w-0">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-800">
                      <th className="py-3 px-3 w-14 border-r border-slate-200">SL</th>
                      <th className="py-3 px-3 min-w-[170px] border-r border-slate-200">
                        PARTICIPANT&apos;S NAME
                      </th>
                      <th className="py-3 px-3 min-w-[170px] border-r border-slate-200">
                        FATHER&apos;S NAME
                      </th>
                      <th className="py-3 px-3 min-w-[144px] w-[144px] whitespace-nowrap border-r border-slate-200">
                        D.O.B
                      </th>
                      <th className="py-3 px-3 w-28 border-r border-slate-200">CLASS</th>
                      <th className="py-3 px-3 w-32 border-r border-slate-200">BOYS/GIRLS</th>
                      <th className="py-3 px-3 w-28 border-r border-slate-200">GROUP</th>
                      <th className="py-3 px-3 min-w-[155px] border-r border-slate-200">EVENT</th>
                      <th className="py-3 px-3 min-w-[170px] border-r border-slate-200">
                        SCHOOL NAME
                      </th>
                      <th className="py-3 px-3 min-w-[130px] border-r border-slate-200">
                        U-DISE CODE
                      </th>
                      <th className="py-3 px-2 w-12 text-center print:hidden" aria-label="Row actions" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {rows.map((row, idx) => {
                      const groupEvents = getGroupDefinition(row.group).events;
                      const takenEventsInSameGroup = new Set(
                        rows
                          .filter(
                            (other) =>
                              other.id !== row.id &&
                              other.group === row.group &&
                              other.gender === row.gender,
                          )
                          .map((other) => other.event),
                      );
                      const isDuplicateSlot = takenEventsInSameGroup.has(row.event);
                      return (
                        <tr
                          key={row.id}
                          className={
                            isDuplicateSlot
                              ? 'bg-red-50/80 hover:bg-red-50'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="py-2 px-3 font-mono-num text-xs text-slate-600 border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="p-1.5 border-r border-slate-200">
                            <input
                              type="text"
                              value={row.participantName}
                              onChange={(e) =>
                                handleRowChange(row.id, 'participantName', e.target.value)
                              }
                              placeholder="Student name"
                              className="w-full px-2.5 py-2 text-sm bg-transparent focus:bg-white rounded border border-transparent focus:border-slate-300 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 border-r border-slate-200">
                            <input
                              type="text"
                              value={row.fatherName}
                              onChange={(e) =>
                                handleRowChange(row.id, 'fatherName', e.target.value)
                              }
                              placeholder="Father's name"
                              className="w-full px-2.5 py-2 text-sm bg-transparent focus:bg-white rounded border border-transparent focus:border-slate-300 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 min-w-[144px] w-[144px] border-r border-slate-200">
                            <input
                              type="text"
                              inputMode="numeric"
                              size={12}
                              maxLength={10}
                              value={row.dob}
                              onChange={(e) =>
                                handleRowChange(
                                  row.id,
                                  'dob',
                                  formatDobInput(e.target.value, row.dob),
                                )
                              }
                              placeholder="DD/MM/YYYY"
                              className="w-full min-w-[126px] px-2.5 py-2 text-sm font-mono-num tracking-normal bg-transparent focus:bg-white rounded border border-transparent focus:border-slate-300 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 border-r border-slate-200">
                            <select
                              value={row.studentClass}
                              onChange={(e) =>
                                handleRowChange(row.id, 'studentClass', e.target.value)
                              }
                              className="w-full px-2 py-2 text-sm bg-transparent focus:bg-white rounded border border-transparent focus:border-slate-300 focus:outline-none"
                            >
                              <option value="">—</option>
                              <option value="PP">PP</option>
                              <option value="I">I</option>
                              <option value="II">II</option>
                              <option value="III">III</option>
                              <option value="IV">IV</option>
                              <option value="V">V</option>
                            </select>
                          </td>
                          <td className="p-1.5 border-r border-slate-200">
                            <select
                              value={row.gender}
                              onChange={(e) =>
                                handleRowChange(row.id, 'gender', e.target.value as Gender)
                              }
                              className="w-full px-2 py-2 text-sm bg-transparent focus:bg-white rounded border border-transparent focus:border-slate-300 focus:outline-none"
                            >
                              <option value="boys">BOYS</option>
                              <option value="girls">GIRLS</option>
                            </select>
                          </td>
                          <td className="p-1.5 border-r border-slate-200">
                            <select
                              value={row.group}
                              onChange={(e) =>
                                handleRowChange(row.id, 'group', e.target.value as AgeGroup)
                              }
                              className="w-full px-2 py-2 text-sm font-mono-num bg-transparent focus:bg-white rounded border border-transparent focus:border-slate-300 focus:outline-none"
                            >
                              {ALL_GROUPS.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-1.5 border-r border-slate-200">
                            <select
                              value={row.event}
                              onChange={(e) =>
                                handleRowChange(row.id, 'event', e.target.value as EventId)
                              }
                              className={`w-full px-2 py-2 text-sm rounded border focus:outline-none ${
                                isDuplicateSlot
                                  ? 'bg-white border-red-400 text-red-900 font-medium'
                                  : 'bg-transparent focus:bg-white border-transparent focus:border-slate-300'
                              }`}
                            >
                              {groupEvents.map((evId) => {
                                const isTakenByOther = takenEventsInSameGroup.has(evId);
                                return (
                                  <option
                                    key={evId}
                                    value={evId}
                                    disabled={isTakenByOther && evId !== row.event}
                                  >
                                    {SPORTS_EVENTS[evId].nameEn}
                                    {isTakenByOther && evId !== row.event
                                      ? ' (Already Entered)'
                                      : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </td>
                          <td className="py-2 px-3 text-xs text-slate-600 bg-slate-50/70 border-r border-slate-200">
                            {schoolName.trim() || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono-num text-xs text-slate-600 bg-slate-50/70 border-r border-slate-200">
                            {udiseCode.trim() || '—'}
                          </td>
                          <td className="p-1.5 text-center print:hidden">
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              disabled={rows.length === 1}
                              aria-label="Remove row"
                              className="inline-flex items-center justify-center w-8 h-8 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 disabled:opacity-30 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Print-only signature block */}
              <div className="hidden print:flex justify-between items-end pt-14 px-2 text-xs text-slate-700">
                <div className="text-center">
                  <div className="w-52 border-t border-slate-600 pt-1">
                    Date &amp; School Seal
                  </div>
                </div>
                <div className="text-center">
                  <div className="w-60 border-t border-slate-600 pt-1">
                    Signature of Head Teacher / Teacher-in-Charge
                  </div>
                </div>
              </div>

              {/* Sheet Footer Controls: Add Row, Save as Draft & Final Submit on one line */}
              <div className="px-4 sm:px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Add Student Row</span>
                  </button>

                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-900 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Save className="w-4 h-4 shrink-0" />
                      <span>Save as Draft</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleFinalSubmit()}
                      className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>{submitting ? 'Submitting...' : 'Final Submit'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  Max 1 entry per Event in each Group (Boys/Girls) · {t.entryDashboard.yogaRuleShort}
                </p>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
