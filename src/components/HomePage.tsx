import { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { AppRoute } from '../types/sports';
import { BrandMark } from './BrandMark';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_athletics_track_1796933284761.jpg';
const CIRCLE_IMAGE = '/src/assets/images/circle_level_meet_1796933284779.jpg';
const GP_IMAGE = '/src/assets/images/gp_level_field_1796933287479.jpg';

export function HomePage({ onNavigate }: HomePageProps) {
  const { t } = useLanguage();
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const markImageFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        {!failedImages.hero ? (
          <img
            src={HERO_IMAGE}
            alt="Primary school athletics track prepared for sports competition day"
            referrerPolicy="no-referrer"
            onError={() => markImageFailed('hero')}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/40"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-orange-300 tracking-wide">
              {t.home.kicker}
            </p>
            <h1
              className="mt-4 font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]"
              style={{ textWrap: 'balance' }}
            >
              {t.home.heroTitle}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
              {t.home.heroDescription}
            </p>

            {/* Primary CTA + Secondary Admin Action on one line */}
            <div className="mt-8 grid grid-cols-2 sm:inline-flex sm:items-center gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('entry')}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2.5 px-3 sm:px-6 py-3 sm:py-3.5 min-h-[46px] text-xs sm:text-base font-semibold text-white bg-orange-600 hover:bg-orange-500 active:bg-orange-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 focus-visible:ring-orange-400"
              >
                <span className="truncate">{t.home.primaryCta}</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('admin-login')}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-3 sm:py-3.5 min-h-[46px] text-xs sm:text-base font-medium text-white bg-white/10 hover:bg-white/18 border border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 focus-visible:ring-white"
              >
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="truncate">{t.home.secondaryCta}</span>
              </button>
            </div>
          </div>

          {/* Clean Full-Width Competition Summary Strip below Hero Content */}
          <div className="mt-14 pt-8 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-white">17</p>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">Primary Schools</p>
            </div>
            <div>
              <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-white">A–E</p>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">Official Age Groups</p>
            </div>
            <div>
              <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-white">10</p>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">Track, Field, Yoga & Gymnastics</p>
            </div>
            <div>
              <p className="font-mono-num text-2xl sm:text-3xl font-semibold text-white">02</p>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">Boys & Girls Categories</p>
            </div>
          </div>
        </div>
      </section>

      {/* Two Competition Levels Section */}
      <section className="py-16 sm:py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              {t.home.levelSectionTitle}
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              {t.home.levelSectionSubtitle}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            {/* School Entry Portal Card */}
            <article className="flex flex-col bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
              <div className="aspect-[4/3] w-full bg-orange-950 overflow-hidden">
                {!failedImages.gp ? (
                  <img
                    src={GP_IMAGE}
                    alt="Primary school sports ground prepared for competition day"
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed('gp')}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-orange-900 to-slate-900 flex items-center justify-center p-6 text-orange-100 text-lg font-semibold">
                    {t.home.gpCardTitle}
                  </div>
                )}
              </div>
              <div className="p-6 sm:p-8 flex flex-col flex-1">
                <p className="text-xs font-medium text-orange-800">{t.home.gpCardMeta}</p>
                <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  {t.home.gpCardTitle}
                </h3>
                <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed flex-1">
                  {t.home.gpCardDesc}
                </p>
                <div className="mt-6 pt-5 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => onNavigate('entry')}
                    className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>{t.home.gpCardBtn}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            </article>

            {/* Authorized Admin Management Card */}
            <article className="flex flex-col bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
              <div className="aspect-[4/3] w-full bg-slate-900 overflow-hidden">
                {!failedImages.circle ? (
                  <img
                    src={CIRCLE_IMAGE}
                    alt="Primary school athletics stadium field with long jump pit and high jump bar"
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed('circle')}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center p-6 text-slate-100 text-lg font-semibold">
                    {t.home.circleCardTitle}
                  </div>
                )}
              </div>
              <div className="p-6 sm:p-8 flex flex-col flex-1">
                <p className="text-xs font-medium text-slate-600">{t.home.circleCardMeta}</p>
                <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  {t.home.circleCardTitle}
                </h3>
                <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed flex-1">
                  {t.home.circleCardDesc}
                </p>
                <div className="mt-6 pt-5 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => onNavigate('admin-login')}
                    className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>{t.home.circleCardBtn}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Quiet Institutional Footer */}
      <footer className="mt-auto bg-slate-950 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark className="w-7 h-7 shrink-0" />
              <span className="font-display text-lg font-bold text-white whitespace-nowrap">
                {t.brandName}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-400 max-w-lg">{t.home.footerTagline}</p>
            <p className="mt-2 text-xs text-slate-500">{t.home.footerCopyright}</p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm">
            <button
              type="button"
              onClick={() => onNavigate('entry')}
              className="text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              {t.nav.entryLogin}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin-login')}
              className="text-slate-300 hover:text-white transition-colors whitespace-nowrap"
            >
              {t.nav.adminLogin}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
