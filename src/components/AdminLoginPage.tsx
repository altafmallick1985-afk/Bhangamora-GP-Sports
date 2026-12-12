import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { verifyAdminLoginCredentials } from '../lib/accessControl';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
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
    authBusy,
    authError,
    adminCredentialsRequired,
    adminCredentialsLoading,
    adminCredentialsVerified,
    setAdminCredentialsVerified,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verifyingCreds, setVerifyingCreds] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);

  const canEnterDashboard =
    authReady &&
    !adminChecking &&
    !adminCredentialsLoading &&
    Boolean(user && isAdmin) &&
    (!adminCredentialsRequired || adminCredentialsVerified);

  useEffect(() => {
    if (canEnterDashboard) {
      onNavigate('admin-dashboard');
    }
  }, [canEnterDashboard, onNavigate]);

  const handleSignIn = async () => {
    clearAuthError();
    await signInWithGoogle();
  };

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredError(null);
    clearAuthError();
    setVerifyingCreds(true);
    try {
      const result = await verifyAdminLoginCredentials(loginId, password);
      if (!result.ok) {
        setCredError(result.error);
        return;
      }
      setAdminCredentialsVerified(true);
      setPassword('');
      if (!user || !isAdmin) {
        await signInWithGoogle();
      }
    } finally {
      setVerifyingCreds(false);
    }
  };

  const handleOwnerRecovery = async () => {
    clearAuthError();
    setCredError(null);
    const signedIn = await signInWithGoogle();
    if (
      signedIn &&
      signedIn.emailVerified &&
      signedIn.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    ) {
      setAdminCredentialsVerified(true);
    } else if (signedIn) {
      setCredError('Only the primary owner Google account can recover Admin Login credentials.');
    }
  };

  const isLoading = !authReady || adminCredentialsLoading || (Boolean(user) && adminChecking);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 py-10 sm:py-14">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 min-h-[40px] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>{t.adminLogin.backHome}</span>
        </button>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Primary Auth Panel */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <p className="text-xs font-medium text-orange-700">{t.adminLogin.kicker}</p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              {t.adminLogin.title}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              {adminCredentialsRequired
                ? 'Enter your Admin Login ID and Password set in the Admin Panel, verified with your authorized Admin account.'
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
                      <p className="mt-2 text-xs font-medium text-red-700">
                        {t.adminLogin.signedInAs}: {user.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleSignIn()}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <span>{t.adminLogin.switchAccountBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signOutUser()}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>{t.adminLogin.signOutBtn}</span>
                    </button>
                  </div>
                </div>
              ) : adminCredentialsRequired && !adminCredentialsVerified ? (
                <div className="space-y-5">
                  <form onSubmit={(e) => void handleCredentialSubmit(e)} className="space-y-4">
                    {credError && (
                      <div
                        role="alert"
                        className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
                      >
                        {credError}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="admin-login-id"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        ADMIN LOGIN ID
                      </label>
                      <div className="relative">
                        <UserRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="admin-login-id"
                          type="text"
                          required
                          autoComplete="username"
                          value={loginId}
                          onChange={(e) => {
                            setLoginId(e.target.value);
                            setCredError(null);
                          }}
                          placeholder="Enter Admin Login ID"
                          className="w-full pl-10 pr-3.5 py-2.5 min-h-[46px] text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                        />
                      </div>
                    </div>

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
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setCredError(null);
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
                      disabled={verifyingCreds || authBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <ShieldCheck className="w-5 h-5 shrink-0" />
                      <span>
                        {verifyingCreds || authBusy
                          ? 'Verifying Admin Credentials...'
                          : user && isAdmin
                            ? 'Unlock Admin Console'
                            : 'Verify ID & Sign In'}
                      </span>
                    </button>
                  </form>

                  {user && isAdmin && (
                    <p className="text-xs text-slate-500">
                      Google session verified as <span className="font-medium text-slate-700">{user.email}</span>.
                    </p>
                  )}

                  {authError && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
                      {t.adminLogin.errorGeneric}
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Forgot Admin Login ID or Password?</span>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleOwnerRecovery()}
                      className="font-semibold text-orange-700 hover:text-orange-800 underline underline-offset-2 disabled:opacity-50"
                    >
                      Recover with Owner Google Account
                    </button>
                  </div>
                </div>
              ) : user && isAdmin ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {t.adminLogin.authorizedTitle}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">{t.adminLogin.authorizedDesc}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {t.adminLogin.signedInAs}: {user.email}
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
                <div className="space-y-4">
                  {adminCredentialsRequired && adminCredentialsVerified && (
                    <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900">
                      Admin Login ID &amp; Password verified. Continue with your authorized Admin
                      Google account to open the Admin Console.
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleSignIn()}
                    className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>{authBusy ? t.adminLogin.signingIn : t.adminLogin.signInBtn}</span>
                  </button>

                  {!adminCredentialsRequired && (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Once signed in, open the <strong>Admin Panel</strong> tab to set your Admin
                      Login ID &amp; Password and manage passwords for all 17 primary schools.
                    </p>
                  )}

                  {authError && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
                      {t.adminLogin.errorGeneric}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Security Context Panel */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-slate-900">
              {t.adminLogin.securityPointsTitle}
            </h2>
            <ul className="mt-4 space-y-3.5">
              {t.adminLogin.securityPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm text-slate-600">
                  <Check className="w-4 h-4 text-orange-700 mt-0.5 shrink-0" />
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
