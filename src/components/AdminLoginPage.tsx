import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { AppRoute } from '../types/sports';

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/core-axis-hg33w/authentication/providers';
const FIREBASE_AUTH_DOMAINS_URL =
  'https://console.firebase.google.com/project/core-axis-hg33w/authentication/settings';

interface AdminLoginPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AdminLoginPage({ onNavigate }: AdminLoginPageProps) {
  const { t } = useLanguage();
  const {
    user,
    authReady,
    isAdmin,
    adminChecking,
    adminConsoleStatusLoading,
    adminConsoleUnlocked,
    authBusy,
    authError,
    signInWithAdminPassword,
    sendAdminPasswordReset,
    signInWithGoogle,
    fullSignOutGoogle,
    clearAuthError,
  } = useAuth();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [providerDisabledError, setProviderDisabledError] = useState(false);
  const [unauthorizedDomainError, setUnauthorizedDomainError] = useState(false);
  const [showSetupOptions, setShowSetupOptions] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (adminConsoleUnlocked) {
      onNavigate('admin-dashboard');
    }
  }, [adminConsoleUnlocked, onNavigate]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setProviderDisabledError(false);
    setUnauthorizedDomainError(false);
    setResetSent(false);
    clearAuthError();

    const result = await signInWithAdminPassword(password);
    if (result.ok) {
      setPassword('');
      return;
    }

    if (
      result.code === 'auth/operation-not-allowed' ||
      result.code === 'auth/admin-restricted-operation'
    ) {
      setProviderDisabledError(true);
    }
    setLocalError(result.error ?? 'Incorrect Admin Password. Please try again.');
  };

  const handleSendResetEmail = async () => {
    setLocalError(null);
    setProviderDisabledError(false);
    setUnauthorizedDomainError(false);
    setResetSent(false);
    clearAuthError();

    const result = await sendAdminPasswordReset();
    if (result.ok) {
      setResetSent(true);
      return;
    }
    if (
      result.code === 'auth/operation-not-allowed' ||
      result.code === 'auth/admin-restricted-operation'
    ) {
      setProviderDisabledError(true);
    }
    setLocalError(result.error ?? 'Could not send password setup link.');
  };

  const handleOneTimeOwnerSetup = async () => {
    setLocalError(null);
    setProviderDisabledError(false);
    setUnauthorizedDomainError(false);
    setResetSent(false);
    clearAuthError();

    const result = await signInWithGoogle();
    if (!result.ok) {
      if (result.code === 'auth/unauthorized-domain') {
        setUnauthorizedDomainError(true);
      }
      setLocalError(result.error ?? 'Owner verification could not be completed.');
    }
  };

  const isLoading = !authReady || (Boolean(user) && (adminChecking || adminConsoleStatusLoading));
  const displayError = localError ?? authError;
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 py-10 sm:py-14">
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 min-h-[40px] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>{t.adminLogin.backHome}</span>
        </button>

        <div className="mt-6">
          {/* Primary Password-Only Auth Panel */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <p className="text-xs font-medium text-orange-700">{t.adminLogin.kicker}</p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              {t.adminLogin.title}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              {t.adminLogin.subtitle}
            </p>

            <div className="mt-8 pt-6 border-t border-slate-200">
              {isLoading ? (
                <div className="py-4 text-sm text-slate-600">{t.adminLogin.verifying}</div>
              ) : user && !isAdmin ? (
                <div className="space-y-5">
                  <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-red-700 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-red-900">
                        {t.adminLogin.unauthorizedTitle}
                      </p>
                      <p className="mt-1 text-sm text-red-800 leading-relaxed">
                        {t.adminLogin.unauthorizedDesc}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void fullSignOutGoogle()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>{t.adminLogin.signOutBtn}</span>
                  </button>
                </div>
              ) : user && isAdmin && adminConsoleUnlocked ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {t.adminLogin.authorizedTitle}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">{t.adminLogin.authorizedDesc}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {t.adminLogin.signedInAs}: A.M
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin-dashboard')}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <span>{t.adminLogin.openDashboardBtn}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              ) : (
                /* ALWAYS SHOW PASSWORD-ONLY ADMIN LOGIN FORM */
                <div className="space-y-5">
                  <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4">
                    {displayError && (
                      <div
                        role="alert"
                        className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
                      >
                        {displayError}
                      </div>
                    )}

                    {providerDisabledError && (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs sm:text-sm text-amber-950 space-y-2">
                        <p className="font-semibold">
                          One-time Firebase Console step (for deployed &amp; mobile password login):
                        </p>
                        <ol className="list-decimal list-inside space-y-1 text-amber-900">
                          <li>
                            Open{' '}
                            <a
                              href={FIREBASE_AUTH_PROVIDERS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold underline underline-offset-2 text-orange-800 hover:text-orange-950"
                            >
                              Firebase Authentication → Sign-in method
                            </a>
                            .
                          </li>
                          <li>
                            Click <strong>Email/Password</strong>, toggle <strong>Enable</strong>{' '}
                            ON, and click <strong>Save</strong>.
                          </li>
                          <li>
                            Set your password once via <em>Send Setup / Reset Link</em> below (or
                            inside Admin Panel), then sign in here with your password on any device.
                          </li>
                        </ol>
                      </div>
                    )}

                    {unauthorizedDomainError && currentHost && (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs sm:text-sm text-amber-950 space-y-1.5">
                        <p className="font-semibold">Add your deployed domain to Firebase:</p>
                        <p>
                          Open{' '}
                          <a
                            href={FIREBASE_AUTH_DOMAINS_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold underline underline-offset-2 text-orange-800 hover:text-orange-950"
                          >
                            Firebase Authentication → Settings → Authorized domains
                          </a>{' '}
                          and add <code className="px-1 py-0.5 bg-amber-100 rounded">{currentHost}</code>
                          . (Or enable <strong>Email/Password</strong> in Firebase Console so
                          password login works on all domains without adding domains.)
                        </p>
                      </div>
                    )}

                    {resetSent && (
                      <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900">
                        Password setup/reset link sent to the registered Admin email address. Set
                        your password from that link, then sign in here with your password only.
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="admin-login-password"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        ADMIN PASSWORD
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-login-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoFocus
                          maxLength={128}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setLocalError(null);
                            clearAuthError();
                          }}
                          placeholder="Enter Admin Password"
                          className="w-full pl-10 pr-11 py-2.5 min-h-[46px] text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <ShieldCheck className="w-5 h-5 shrink-0" />
                      <span>{authBusy ? t.adminLogin.signingIn : t.adminLogin.signInBtn}</span>
                    </button>
                  </form>

                  {/* Collapsible First-Time Setup / Forgot Password Drawer */}
                  <div className="pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowSetupOptions((prev) => !prev)}
                      className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
                    >
                      <span>First-time password setup or forgot password?</span>
                      {showSetupOptions ? (
                        <ChevronUp className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      )}
                    </button>

                    {showSetupOptions && (
                      <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs text-slate-600">
                        <p className="leading-relaxed">
                          If you have not set your Admin Password yet or forgot it, send a password
                          setup/reset link or verify once as the owner to set your password in{' '}
                          <strong>Admin Panel</strong>.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void handleSendResetEmail()}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors disabled:opacity-50"
                          >
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span>Send Setup / Reset Link</span>
                          </button>
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void handleOneTimeOwnerSetup()}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] text-xs font-semibold text-orange-800 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg transition-colors disabled:opacity-50"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>One-Time Owner Setup</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
