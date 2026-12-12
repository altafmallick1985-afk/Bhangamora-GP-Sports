import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockOpen,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GP_SCHOOLS, type SchoolInfo } from '../data/schools';
import {
  loadAllSchoolAccessForAdmin,
  saveSchoolPasswordByAdmin,
  setAllSchoolsAccessEnabledByAdmin,
  setAllSchoolsEntryLockedByAdmin,
  setSchoolAccessEnabledByAdmin,
  setSchoolEntryLockedByAdmin,
  subscribeAllSchoolAccessForAdmin,
  type SchoolAccessRecord,
} from '../lib/accessControl';

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/core-axis-hg33w/authentication/providers';

interface AdminPanelSectionProps {
  uid: string;
  adminPanelLockToken: string | null;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
}

export function AdminPanelSection({
  uid,
  adminPanelLockToken,
  onFeedback,
}: AdminPanelSectionProps) {
  const { adminConsolePasswordSet, hasPasswordProvider, saveAdminConsolePassword } = useAuth();
  const [loading, setLoading] = useState(true);
  const [schoolAccess, setSchoolAccess] = useState<Record<string, SchoolAccessRecord>>({});

  // Admin Login Password form (synced to server scrypt hash + Firebase Auth password)
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [requireCurrentPassword, setRequireCurrentPassword] = useState(false);
  const [needsProviderEnable, setNeedsProviderEnable] = useState(false);
  const [savingAdminCreds, setSavingAdminCreds] = useState(false);

  // Per-school password editor
  const [editingUdise, setEditingUdise] = useState<string | null>(null);
  const [schoolPasswordInput, setSchoolPasswordInput] = useState('');
  const [showSchoolPassword, setShowSchoolPassword] = useState(false);
  const [savingSchoolUdise, setSavingSchoolUdise] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadPanelData = useCallback(async () => {
    setLoading(true);
    try {
      const schoolsMap = await loadAllSchoolAccessForAdmin();
      setSchoolAccess(schoolsMap);
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to load Admin Panel settings.',
      });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    void loadPanelData();
    const unsubscribe = subscribeAllSchoolAccessForAdmin((liveMap) => {
      setSchoolAccess(liveMap);
    });
    return () => {
      unsubscribe();
    };
  }, [loadPanelData]);

  const handleSaveAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNeedsProviderEnable(false);

    if (adminPassword.length < 6) {
      onFeedback({ tone: 'error', text: 'Admin Password must be at least 6 characters.' });
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      onFeedback({ tone: 'error', text: 'Admin Password and Confirm Password do not match.' });
      return;
    }

    setSavingAdminCreds(true);
    try {
      const result = await saveAdminConsolePassword(
        adminPassword,
        adminConfirmPassword,
        adminPanelLockToken,
        requireCurrentPassword ? currentAdminPassword : undefined,
      );
      if (!result.ok) {
        onFeedback({
          tone: 'error',
          text: result.error ?? 'Failed to save Admin Login Password.',
        });
        return;
      }

      setCurrentAdminPassword('');
      setAdminPassword('');
      setAdminConfirmPassword('');

      if (result.needsEnableProvider) {
        setNeedsProviderEnable(true);
        onFeedback({
          tone: 'success',
          text: 'Admin Password saved for this browser. Enable Email/Password in Firebase Console once and click Save again so it also works on deployed mobile browsers.',
        });
      } else if (result.requiresRecentLogin) {
        setRequireCurrentPassword(true);
        onFeedback({
          tone: 'success',
          text: 'Password saved for this browser. Enter your Current Admin Password once to also sync across deployed mobile browsers.',
        });
      } else {
        setRequireCurrentPassword(false);
        onFeedback({
          tone: 'success',
          text: 'Admin Login Password saved! You can now sign in with only this password on any browser or deployed URL.',
        });
      }
    } finally {
      setSavingAdminCreds(false);
    }
  };

  const handleSaveSchoolPassword = async (school: SchoolInfo) => {
    if (schoolPasswordInput.length < 4) {
      onFeedback({
        tone: 'error',
        text: `Password for ${school.name} must be at least 4 characters.`,
      });
      return;
    }

    setSavingSchoolUdise(school.udiseCode);
    try {
      const currentEnabled = schoolAccess[school.udiseCode]?.enabled ?? true;
      const currentLocked = schoolAccess[school.udiseCode]?.entryLocked ?? false;
      await saveSchoolPasswordByAdmin({
        school,
        password: schoolPasswordInput,
        enabled: currentEnabled,
        entryLocked: currentLocked,
        uid,
      });
      setSchoolAccess((prev) => ({
        ...prev,
        [school.udiseCode]: {
          udiseCode: school.udiseCode,
          schoolName: school.name,
          enabled: currentEnabled,
          passwordSet: true,
          entryLocked: currentLocked,
        },
      }));
      setEditingUdise(null);
      setSchoolPasswordInput('');
      setShowSchoolPassword(false);
      onFeedback({
        tone: 'success',
        text: `Password updated for ${school.name}.`,
      });
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : `Failed to save password for ${school.name}.`,
      });
    } finally {
      setSavingSchoolUdise(null);
    }
  };

  const handleToggleSchoolEnabled = async (school: SchoolInfo) => {
    const current = schoolAccess[school.udiseCode];
    const nextEnabled = !(current?.enabled ?? true);
    const passwordSet = current?.passwordSet === true;
    const entryLocked = current?.entryLocked === true;

    setSavingSchoolUdise(school.udiseCode);
    try {
      await setSchoolAccessEnabledByAdmin({
        school,
        enabled: nextEnabled,
        passwordSet,
        entryLocked,
        uid,
      });
      setSchoolAccess((prev) => ({
        ...prev,
        [school.udiseCode]: {
          udiseCode: school.udiseCode,
          schoolName: school.name,
          enabled: nextEnabled,
          passwordSet,
          entryLocked,
        },
      }));
      onFeedback({
        tone: 'success',
        text: `${school.name} school login is now ${nextEnabled ? 'Enabled' : 'Disabled'}.`,
      });
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : `Failed to update status for ${school.name}.`,
      });
    } finally {
      setSavingSchoolUdise(null);
    }
  };

  const handleToggleSchoolLock = async (school: SchoolInfo) => {
    const current = schoolAccess[school.udiseCode];
    const nextLocked = !(current?.entryLocked === true);
    const enabled = current ? current.enabled : true;
    const passwordSet = current?.passwordSet === true;

    setSavingSchoolUdise(school.udiseCode);
    try {
      await setSchoolEntryLockedByAdmin({
        school,
        entryLocked: nextLocked,
        enabled,
        passwordSet,
        uid,
      });
      setSchoolAccess((prev) => ({
        ...prev,
        [school.udiseCode]: {
          udiseCode: school.udiseCode,
          schoolName: school.name,
          enabled,
          passwordSet,
          entryLocked: nextLocked,
        },
      }));
      onFeedback({
        tone: 'success',
        text: nextLocked
          ? `Locked entry portal for ${school.name}. School can only view/download PDF until unlocked.`
          : `Unlocked entry portal for ${school.name}. School can now enter or update entries.`,
      });
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : `Failed to update lock status for ${school.name}.`,
      });
    } finally {
      setSavingSchoolUdise(null);
    }
  };

  const handleBulkToggle = async (enabled: boolean) => {
    setBulkBusy(true);
    try {
      await setAllSchoolsAccessEnabledByAdmin({
        enabled,
        existingAccess: schoolAccess,
        uid,
      });
      const updated: Record<string, SchoolAccessRecord> = {};
      for (const school of GP_SCHOOLS) {
        updated[school.udiseCode] = {
          udiseCode: school.udiseCode,
          schoolName: school.name,
          enabled,
          passwordSet: schoolAccess[school.udiseCode]?.passwordSet === true,
          entryLocked: schoolAccess[school.udiseCode]?.entryLocked === true,
        };
      }
      setSchoolAccess(updated);
      onFeedback({
        tone: 'success',
        text: enabled
          ? 'Enabled School Login for all 17 primary schools.'
          : 'Disabled School Login for all 17 primary schools.',
      });
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update all school statuses.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkLockToggle = async (entryLocked: boolean) => {
    setBulkBusy(true);
    try {
      await setAllSchoolsEntryLockedByAdmin({
        entryLocked,
        existingAccess: schoolAccess,
        uid,
      });
      const updated: Record<string, SchoolAccessRecord> = {};
      for (const school of GP_SCHOOLS) {
        const current = schoolAccess[school.udiseCode];
        updated[school.udiseCode] = {
          udiseCode: school.udiseCode,
          schoolName: school.name,
          enabled: current ? current.enabled : true,
          passwordSet: current?.passwordSet === true,
          entryLocked,
        };
      }
      setSchoolAccess(updated);
      onFeedback({
        tone: 'success',
        text: entryLocked
          ? 'Locked entry submission for all 17 primary schools.'
          : 'Unlocked entry submission for all 17 primary schools.',
      });
    } catch (err) {
      onFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to update lock status for all schools.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const passwordsConfiguredCount = GP_SCHOOLS.filter(
    (s) => schoolAccess[s.udiseCode]?.passwordSet === true,
  ).length;
  const activeSchoolsCount = GP_SCHOOLS.filter(
    (s) => (schoolAccess[s.udiseCode]?.enabled ?? true) === true,
  ).length;
  const lockedSchoolsCount = GP_SCHOOLS.filter(
    (s) => schoolAccess[s.udiseCode]?.entryLocked === true,
  ).length;

  return (
    <div className="space-y-6">
      {/* SECTION 1: ADMIN LOGIN PASSWORD SETTINGS */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Admin Login Password Settings
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
              Set or update the Admin Login Password. Once set, signing out and signing back in
              uses only this password.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border shrink-0 self-start sm:self-center ${
              hasPasswordProvider || adminConsolePasswordSet
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {hasPasswordProvider
                ? 'All Devices Active'
                : adminConsolePasswordSet
                  ? 'Password Active'
                  : 'Not Set Yet'}
            </span>
          </span>
        </div>

        <form onSubmit={(e) => void handleSaveAdminPassword(e)} className="p-6 space-y-4">
          {needsProviderEnable && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs sm:text-sm text-amber-950 space-y-1">
              <p className="font-semibold">
                One-time step for deployed &amp; mobile password login:
              </p>
              <p>
                Open{' '}
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-2 text-orange-800 hover:text-orange-950"
                >
                  Firebase Authentication → Sign-in method
                </a>
                , turn ON <strong>Email/Password</strong>, click <strong>Save</strong>, then save
                your password here once more.
              </p>
            </div>
          )}

          <div
            className={`grid grid-cols-1 ${
              requireCurrentPassword ? 'md:grid-cols-3' : 'md:grid-cols-2'
            } gap-4`}
          >
            {requireCurrentPassword && (
              <div>
                <label
                  htmlFor="panel-current-admin-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  CURRENT ADMIN PASSWORD
                </label>
                <input
                  id="panel-current-admin-password"
                  type={showAdminPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentAdminPassword}
                  onChange={(e) => setCurrentAdminPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>
            )}
            <div>
              <label
                htmlFor="panel-admin-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {adminConsolePasswordSet ? 'NEW ADMIN PASSWORD' : 'ADMIN PASSWORD'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="panel-admin-password"
                  type={showAdminPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full pl-9 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((prev) => !prev)}
                  aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                >
                  {showAdminPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="panel-admin-confirm-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                CONFIRM PASSWORD
              </label>
              <input
                id="panel-admin-confirm-password"
                type={showAdminPassword ? 'text' : 'password'}
                required
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                value={adminConfirmPassword}
                onChange={(e) => setAdminConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-slate-500">
              Passwords are stored as salted cryptographic hashes and verified strictly on the
              server.
            </p>
            <button
              type="submit"
              disabled={savingAdminCreds}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{savingAdminCreds ? 'Saving...' : 'Save Admin Password'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* SECTION 2: SCHOOL-WISE ENTRY PASSWORDS & ACCESS CONTROL (17 SCHOOLS) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              School-wise Entry Password &amp; Access Control (17 Primary Schools)
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
              Set passwords, enable/disable School Login, and Lock/Unlock entry submission for each
              school.{' '}
              <span className="font-mono-num font-semibold text-slate-800">
                {passwordsConfiguredCount}/17 passwords · {activeSchoolsCount}/17 login active ·{' '}
                {lockedSchoolsCount}/17 entry locked
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={bulkBusy || loading}
              onClick={() => void handleBulkLockToggle(false)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <LockOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Unlock All</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy || loading}
              onClick={() => void handleBulkLockToggle(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Lock All</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy || loading}
              onClick={() => void handleBulkToggle(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <span>Enable All Logins</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy || loading}
              onClick={() => void handleBulkToggle(false)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <span>Disable All Logins</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-slate-600">Loading school access settings...</div>
        ) : (
          <div className="divide-y divide-slate-200">
            {GP_SCHOOLS.map((school) => {
              const rec = schoolAccess[school.udiseCode];
              const isEnabled = rec ? rec.enabled : true;
              const hasPassword = rec ? rec.passwordSet : false;
              const isEntryLocked = rec ? rec.entryLocked : false;
              const isEditing = editingUdise === school.udiseCode;
              const isSaving = savingSchoolUdise === school.udiseCode;

              return (
                <div key={school.udiseCode} className="px-4 sm:px-6 py-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-num text-xs font-semibold text-slate-400">
                          {String(school.sl).padStart(2, '0')}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900">{school.name}</h3>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-mono-num text-slate-500">
                          U-DISE: {school.udiseCode}
                        </span>
                        <span
                          className={`font-semibold ${
                            hasPassword ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {hasPassword ? 'Password Set' : 'No Password Set'}
                        </span>
                        <span
                          className={`font-semibold ${
                            isEntryLocked ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {isEntryLocked ? 'Entry Locked (Submitted)' : 'Entry Unlocked'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isSaving || bulkBusy}
                        onClick={() => void handleToggleSchoolLock(school)}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                          isEntryLocked
                            ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-500'
                            : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        {isEntryLocked ? (
                          <>
                            <LockOpen className="w-3.5 h-3.5 shrink-0" />
                            <span>Unlock Entry</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>Lock Entry</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isSaving || bulkBusy}
                        onClick={() => void handleToggleSchoolEnabled(school)}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                          isEnabled
                            ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                            : 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                        }`}
                      >
                        <span>{isEnabled ? 'Login On' : 'Login Off'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          if (isEditing) {
                            setEditingUdise(null);
                            setSchoolPasswordInput('');
                            setShowSchoolPassword(false);
                          } else {
                            setEditingUdise(school.udiseCode);
                            setSchoolPasswordInput('');
                            setShowSchoolPassword(false);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[#7C2D12] bg-[#FFF3E0] hover:bg-[#FFE4BD] border border-[#F6C88F] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        <KeyRound className="w-3.5 h-3.5 shrink-0 text-[#C2410C]" />
                        <span>{hasPassword ? 'Change Password' : 'Set Password'}</span>
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="p-3.5 rounded-lg bg-[#FFF8EE] border border-[#F6C88F] flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="relative flex-1">
                        <input
                          type={showSchoolPassword ? 'text' : 'password'}
                          value={schoolPasswordInput}
                          onChange={(e) => setSchoolPasswordInput(e.target.value)}
                          placeholder={`Enter new password for ${school.name} (min 4 chars)`}
                          autoComplete="new-password"
                          className="w-full pl-3.5 pr-10 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSchoolPassword((prev) => !prev)}
                          aria-label={showSchoolPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                        >
                          {showSchoolPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleSaveSchoolPassword(school)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{isSaving ? 'Saving...' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => {
                            setEditingUdise(null);
                            setSchoolPasswordInput('');
                            setShowSchoolPassword(false);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
