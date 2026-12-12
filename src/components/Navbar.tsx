import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { AppRoute } from '../types/sports';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (route: AppRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(route, sectionId);
  };

  const isEntryActive = currentRoute === 'entry';
  const isAdminActive =
    currentRoute === 'admin-login' || currentRoute === 'admin-dashboard';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 rounded-md shrink-0"
        >
          <BrandMark className="w-8 h-8 shrink-0" />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {t.brandName}
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              currentRoute === 'home'
                ? 'text-slate-950 border-orange-600'
                : 'border-transparent hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            {t.nav.home}
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('home', 'events-section')}
            className="py-1 border-b-2 border-transparent hover:text-slate-950 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.events}
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('admin-login')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              isAdminActive
                ? 'text-slate-950 border-orange-600'
                : 'border-transparent hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            {t.nav.adminLogin}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action & Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('entry')}
            className={`hidden md:inline-flex items-center justify-center px-4 py-2 min-h-[40px] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              isEntryActive
                ? 'bg-slate-900 text-white'
                : 'bg-orange-600 text-white hover:bg-orange-500'
            }`}
          >
            {t.nav.entryLogin}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.menu}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white">
          <nav aria-label="Mobile navigation" className="px-4 py-3 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className={`w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                currentRoute === 'home'
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.nav.home}
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home', 'events-section')}
              className="w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {t.nav.events}
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('entry')}
              className={`w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                isEntryActive
                  ? 'bg-orange-50 text-orange-800'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.nav.entryLogin}
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('admin-login')}
              className={`w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                isAdminActive
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.nav.adminLogin}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
