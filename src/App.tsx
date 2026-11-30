/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type AppRoute } from './components/Header.tsx';
import { ToastContainer, type ToastItem } from './components/Toast.tsx';
import { TRANSLATIONS, type Language } from './i18n.ts';
import { AdminPage } from './pages/AdminPage.tsx';
import { SubmitPage } from './pages/SubmitPage.tsx';
import { TrackPage } from './pages/TrackPage.tsx';

function parseLocation(): { route: AppRoute; codeParam: string } {
  const pathname = window.location.pathname;
  const searchParams = new URLSearchParams(window.location.search);
  const codeParam = searchParams.get('code') ?? '';

  if (pathname === '/track' || pathname.startsWith('/track/')) {
    return { route: '/track', codeParam };
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return { route: '/admin', codeParam: '' };
  }
  return { route: '/', codeParam: '' };
}

export default function App() {
  const [locationState, setLocationState] = useState(parseLocation);
  const [language, setLanguage] = useState<Language>('en');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    function onPopState() {
      setLocationState(parseLocation());
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNavigate = useCallback((path: string) => {
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({}, '', path);
    }
    setLocationState(parseLocation());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const t = TRANSLATIONS[language];

  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#1A1D1B]">
        <Header
          currentPath={locationState.route}
          onNavigate={handleNavigate}
          language={language}
          onLanguageChange={setLanguage}
          t={t}
        />

        <main className="flex-1">
          {locationState.route === '/' && (
            <SubmitPage t={t} onNavigate={handleNavigate} onToast={addToast} />
          )}
          {locationState.route === '/track' && (
            <TrackPage
              t={t}
              language={language}
              initialCode={locationState.codeParam}
              onToast={addToast}
            />
          )}
          {locationState.route === '/admin' && (
            <AdminPage t={t} language={language} onToast={addToast} />
          )}
        </main>

        <Footer onNavigate={handleNavigate} t={t} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </ErrorBoundary>
  );
}
