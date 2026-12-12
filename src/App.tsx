import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginPage } from './components/AdminLoginPage';
import { EntryDashboard } from './components/EntryDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePage } from './components/HomePage';
import { Navbar } from './components/Navbar';
import { SchoolEntryLogin } from './components/SchoolEntryLogin';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import type { AppRoute } from './types/sports';

function readRouteFromHash(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (raw === 'entry' || raw === 'entry-login' || raw === 'entry-circle' || raw === 'entry-gp') {
    return 'entry';
  }
  if (raw === 'admin-login' || raw === 'admin-dashboard') {
    return raw;
  }
  return 'home';
}

function SportsAppShell() {
  const [route, setRoute] = useState<AppRoute>(() => readRouteFromHash());
  const { authenticatedSchool, authenticatedSchoolTokenId, logoutSchool } = useAuth();

  useEffect(() => {
    const onHashChange = () => {
      setRoute(readRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, sectionId?: string) => {
    setRoute(nextRoute);
    const targetHash = nextRoute === 'home' ? '#home' : `#${nextRoute}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }

    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 print:min-h-0 print:block print:bg-white">
      <Navbar currentRoute={route} onNavigate={navigate} />

      {route === 'home' && <HomePage onNavigate={navigate} />}
      {route === 'entry' &&
        (authenticatedSchool && authenticatedSchoolTokenId ? (
          <EntryDashboard
            onNavigate={navigate}
            authenticatedSchool={authenticatedSchool}
            schoolTokenId={authenticatedSchoolTokenId}
            onLogoutSchool={logoutSchool}
          />
        ) : (
          <SchoolEntryLogin onNavigate={navigate} />
        ))}
      {route === 'admin-login' && <AdminLoginPage onNavigate={navigate} />}
      {route === 'admin-dashboard' && <AdminDashboard onNavigate={navigate} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <SportsAppShell />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
