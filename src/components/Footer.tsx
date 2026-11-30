import type { Translations } from '../i18n.ts';

interface FooterProps {
  onNavigate: (path: string) => void;
  t: Translations;
}

export function Footer({ onNavigate, t }: FooterProps) {
  return (
    <footer className="mt-auto border-t border-[#DCD8CE] bg-[#FAF9F6]">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-xs text-[#5C615D] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="space-y-1">
          <p className="font-medium text-[#1A1D1B]">{t.footer.schoolName}</p>
          <p>{t.footer.tagline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:text-[#1A1D1B] hover:underline underline-offset-4 whitespace-nowrap"
          >
            {t.nav.submit}
          </a>
          <a
            href="/track"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/track');
            }}
            className="hover:text-[#1A1D1B] hover:underline underline-offset-4 whitespace-nowrap"
          >
            {t.nav.track}
          </a>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/admin');
            }}
            className="hover:text-[#1A1D1B] hover:underline underline-offset-4 whitespace-nowrap"
          >
            {t.nav.moderator}
          </a>
        </div>
      </div>
    </footer>
  );
}
