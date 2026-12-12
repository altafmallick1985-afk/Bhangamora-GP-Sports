import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import {
  fetchAdminPanelLockStatus,
  setupAdminPanelPassword,
  unlockAdminPanelWithPassword,
} from '../lib/adminPanelLock';

interface AdminPanelPasswordGateProps {
  onUnlocked: (panelToken: string, expiresAt: number, envManaged: boolean) => void;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
}

export function AdminPanelPasswordGate({
  onUnlocked,
  onFeedback,
}: AdminPanelPasswordGateProps) {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    setCheckingStatus(true);
    setLocalError(null);
    try {
      const status = await fetchAdminPanelLockStatus(null);
      setNeedsSetup(status.needsSetup);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Unable to check Admin Panel lock status.',
      );
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (needsSetup) {
      if (password.length < 6) {
        setLocalError('Admin Panel password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Password and Confirm Password do not match.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await setupAdminPanelPassword(password, confirmPassword);
        setPassword('');
        setConfirmPassword('');
        onFeedback({
          tone: 'success',
          text: 'Admin Panel password saved securely. Admin Panel is now unlocked.',
        });
        onUnlocked(res.panelToken, res.expiresAt, res.envManaged);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not save Admin Panel password.';
        setLocalError(msg);
        onFeedback({ tone: 'error', text: msg });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setLocalError('Please enter the Admin Panel password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await unlockAdminPanelWithPassword(password);
      setPassword('');
      onFeedback({
        tone: 'success',
        text: 'Admin Panel unlocked.',
      });
      onUnlocked(res.panelToken, res.expiresAt, res.envManaged);
    } catch (err) {
      const typedErr = err as Error & { code?: string };
      if (typedErr.code === 'NEEDS_SETUP') {
        setNeedsSetup(true);
      }
      const msg = typedErr.message || 'Incorrect Admin Panel password.';
      setLocalError(msg);
      onFeedback({ tone: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-md mx-auto py-6 sm:py-10">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-5 bg-slate-900 text-white flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-orange-500/20 border border-orange-400/30 flex items-center justify-center shrink-0">
            {needsSetup ? (
              <ShieldCheck className="w-5 h-5 text-orange-300" />
            ) : (
              <Lock className="w-5 h-5 text-orange-300" />
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-orange-300">
              Admin Panel Access
            </p>
            <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight">
              {checkingStatus
                ? 'Checking Access...'
                : needsSetup
                  ? 'Set Admin Panel Password'
                  : 'Enter Admin Panel Password'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {needsSetup
                ? 'First-time setup: create the password used to unlock the Admin Panel.'
                : 'Enter the Admin Panel password to manage school logins, passwords, and entry locks.'}
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {localError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-red-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{localError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="admin-panel-password-input"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
            >
              {needsSetup ? 'New Admin Panel Password' : 'Admin Panel Password'}
            </label>
            <div className="relative">
              <input
                id="admin-panel-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                disabled={checkingStatus || submitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder={needsSetup ? 'Enter new password (min 6 chars)' : 'Enter password'}
                className="w-full pl-4 pr-11 py-3 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div>
              <label
                htmlFor="admin-panel-confirm-password-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Confirm Password
              </label>
              <input
                id="admin-panel-confirm-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                disabled={checkingStatus || submitting}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Re-enter password"
                className="w-full px-4 py-3 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={
              checkingStatus ||
              submitting ||
              !password ||
              (needsSetup && !confirmPassword)
            }
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-xl transition-colors"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {submitting
                ? needsSetup
                  ? 'Saving Password...'
                  : 'Verifying...'
                : needsSetup
                  ? 'Save Password & Unlock Admin Panel'
                  : 'Unlock Admin Panel'}
            </span>
          </button>
        </form>
      </div>
    </section>
  );
}
