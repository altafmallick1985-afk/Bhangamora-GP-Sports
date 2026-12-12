import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { AppRoute } from '../types/sports';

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
    adminConsolePasswordSet,
    adminConsoleStatusLoading,
    adminConsoleUnlocked,
    authBusy,
    authError,
    unlockAdminConsoleWithPassword,
    signInWithGoogle,
    fullSignOutGoogle,
    clearAuthError,
  } = useAuth();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (adminConsoleUnlocked) {
      onNavigate('admin-dashboard');
    }
  }, [adminConsoleUnlocked, onNavigate]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const result = await unlockAdminConsoleWithPassword(password);
    if (result.ok) {
      setPassword('');
      return;
    }
    setLocalError(result.error ?? 'Incorrect Admin Password. Please try again.');
  };

  const handleOneTimeDeviceSetup = async () => {
    setLocalError(null);
    clearAuthError();
    await signInWithGoogle();
  };

  const isLoading = !authReady || (Boolean(user) && (adminChecking || adminConsoleStatusLoading));
  const displayError = localError ?? authError;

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
          {/* Primary Auth Panel */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <p className="text-xs font-medium text-orange-700">{t.adminLogin.kicker}</p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              {t.adminLogin.title}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              {user && isAdmin && adminConsolePasswordSet
                ? 'Enter the Admin Password set in Admin Panel to sign in to the Admin Console.'
                : t.adminLogin.subtitle}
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
              ) : user && isAdmin && adminConsolePasswordSet && !adminConsoleUnlocked ? (
                /* PASSWORD-ONLY ADMIN LOGIN (ZERO GOOGLE SIGN-IN REQUIRED) */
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
                      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <ShieldCheck className="w-5 h-5 shrink-0" />
                      <span>{authBusy ? t.adminLogin.signingIn : t.adminLogin.signInBtn}</span>
                    </button>
                  </form>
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
                /* FIRST-TIME DEVICE ACTIVATION (ONLY NEEDED ONCE ON A NEW BROWSER) */
                <div className="space-y-4">
                  {displayError && (
                    <div
                      role="alert"
                      className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
                    >
                      {displayError}
                    </div>
                  )}

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-700 leading-relaxed">
                    Verify your owner account <strong>once</strong> on this browser, then set your{' '}
                    <strong>Admin Login Password</strong> inside the <strong>Admin Panel</strong>.
                    After that, signing out and signing back in will use{' '}
                    <strong>only your password</strong>.
                  </div>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleOneTimeDeviceSetup()}
                    className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>
                      {authBusy ? 'Verifying...' : 'Verify Owner Account (One-Time Setup)'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
