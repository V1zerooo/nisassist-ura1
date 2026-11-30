import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { Language, Translations } from '../i18n.ts';
import { NisEmblem } from './NisEmblem.tsx';

export type AppRoute = '/' | '/track' | '/admin';

interface HeaderProps {
  currentPath: AppRoute;
  onNavigate: (path: string) => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  t: Translations;
}

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'kk', label: 'KZ' },
  { code: 'ru', label: 'RU' },
];

export function Header({
  currentPath,
  onNavigate,
  language,
  onLanguageChange,
  t,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { path: AppRoute; label: string }[] = [
    { path: '/', label: t.nav.submit },
    { path: '/track', label: t.nav.track },
    { path: '/admin', label: t.nav.moderator },
  ];

  function handleNav(path: AppRoute) {
    setMobileOpen(false);
    onNavigate(path);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#DCD8CE] bg-[#FAF9F6]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3.5 sm:gap-6 sm:px-8 lg:gap-8">
        {/* Zone 1: Brand Emblem + Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="flex shrink-0 items-center gap-2 text-[#1A1D1B] transition-opacity duration-150 hover:opacity-80 whitespace-nowrap sm:gap-3"
        >
          <NisEmblem className="h-7 w-7 shrink-0 sm:h-8 sm:w-8" />
          <span className="font-display text-base font-semibold tracking-tight whitespace-nowrap sm:text-lg">
            NISAssist.URA
          </span>
        </a>

        {/* Zone 2: Clean Institutional Navigation Links */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-8">
          {navItems.map((item) => {
            const active = currentPath === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'font-semibold text-[#164E33]'
                    : 'font-medium text-[#5C615D] hover:text-[#1A1D1B]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#164E33]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Minimal Typographic Language Switcher + Mobile Trigger */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div
            role="group"
            aria-label="Language switcher"
            className="flex items-center gap-0.5 text-xs sm:gap-1"
          >
            {LANGUAGES.map((lang, idx) => {
              const selected = language === lang.code;
              return (
                <span key={lang.code} className="inline-flex items-center">
                  {idx > 0 && (
                    <span aria-hidden="true" className="mx-0.5 text-[#DCD8CE] sm:mx-1">
                      /
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onLanguageChange(lang.code)}
                    aria-pressed={selected}
                    className={`min-h-[36px] px-1 py-1 tracking-wide whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer sm:px-1.5 ${
                      selected
                        ? 'font-semibold text-[#164E33] underline decoration-[#164E33] underline-offset-4'
                        : 'font-medium text-[#5C615D] hover:text-[#1A1D1B]'
                    }`}
                  >
                    {lang.label}
                  </button>
                </span>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.menuClose : t.nav.menuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] text-[#1A1D1B] md:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#DCD8CE] bg-[#FFFFFF] px-5 py-2 md:hidden"
        >
          <div className="divide-y divide-[#DCD8CE]">
            {navItems.map((item) => {
              const active = currentPath === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.path);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[48px] items-center justify-between text-sm transition-colors ${
                    active
                      ? 'font-semibold text-[#164E33]'
                      : 'font-medium text-[#1A1D1B]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="h-1.5 w-1.5 bg-[#164E33]" aria-hidden="true" />
                  )}
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
