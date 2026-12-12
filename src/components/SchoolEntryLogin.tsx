import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, School } from 'lucide-react';
import { GP_SCHOOLS } from '../data/schools';
import { useAuth } from '../context/AuthContext';
import { verifySchoolLogin } from '../lib/accessControl';
import type { AppRoute } from '../types/sports';

interface SchoolEntryLoginProps {
  onNavigate: (route: AppRoute) => void;
}

export function SchoolEntryLogin({ onNavigate }: SchoolEntryLoginProps) {
  const { setSchoolSession } = useAuth();
  const [selectedUdise, setSelectedUdise] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedSchool = GP_SCHOOLS.find((s) => s.udiseCode === selectedUdise);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedSchool) {
      setErrorMsg('Please select your Primary School first.');
      return;
    }
    if (!password.trim()) {
      setErrorMsg('Please enter the school password provided by Admin.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifySchoolLogin(selectedSchool.udiseCode, password);
      if (result.ok) {
        setSchoolSession(result.school, result.tokenId);
        setPassword('');
      } else {
        setErrorMsg(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50 py-10 sm:py-14">
      <div className="max-w-xl mx-auto px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950 min-h-[40px] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Back to Home</span>
        </button>

        <section className="mt-5 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-6 py-5 bg-slate-900 text-white">
            <p className="text-xs font-medium text-orange-300 tracking-wide">
              BHANGAMORA GP SPORTS · SCHOOL PORTAL
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight">
              School Login
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Select your Primary School and enter the password assigned by the Admin.
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 sm:p-8 space-y-5">
            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="entry-login-school"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                1. SELECT PRIMARY SCHOOL (17 SCHOOLS)
              </label>
              <div className="relative">
                <School className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="entry-login-school"
                  required
                  value={selectedUdise}
                  onChange={(e) => {
                    setSelectedUdise(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full pl-10 pr-3.5 py-2.5 min-h-[46px] text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                >
                  <option value="">— Select Your School —</option>
                  {GP_SCHOOLS.map((school) => (
                    <option key={school.udiseCode} value={school.udiseCode}>
                      {school.name}
                    </option>
                  ))}
                </select>
              </div>
              {selectedSchool && (
                <p className="mt-1.5 text-xs font-mono-num text-slate-500">
                  U-DISE Code: <span className="font-semibold text-slate-700">{selectedSchool.udiseCode}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="entry-login-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                2. SCHOOL PASSWORD
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="entry-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter school password"
                  className="w-full pl-10 pr-11 py-2.5 min-h-[46px] text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedUdise}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm sm:text-base font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 rounded-lg transition-colors"
            >
              <span>{submitting ? 'Verifying School Password...' : 'School Login'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <p className="text-xs text-slate-500 text-center leading-relaxed">
              School passwords and portal access are managed by the Competition Admin inside the
              Admin Panel.
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
