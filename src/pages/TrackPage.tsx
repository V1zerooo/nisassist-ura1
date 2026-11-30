import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Copy, Loader2, Search, ServerCrash } from 'lucide-react';
import { isValidPublicCode, normalizePublicCode, type SupportRequest } from '../../shared/types.ts';
import { ApiClientError, trackRequest } from '../api.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatDateTime, StatusTimeline } from '../components/StatusTimeline.tsx';
import type { Language, Translations } from '../i18n.ts';

interface TrackPageProps {
  t: Translations;
  language: Language;
  initialCode?: string;
  onToast: (type: 'success' | 'error', message: string) => void;
}

type TrackErrorState = 'invalid' | 'not_found' | 'server_error' | null;

export function TrackPage({ t, language, initialCode = '', onToast }: TrackPageProps) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState<TrackErrorState>(null);
  const [result, setResult] = useState<SupportRequest | null>(null);
  const [copied, setCopied] = useState(false);

  const locale = language === 'kk' ? 'kk-KZ' : language === 'ru' ? 'ru-RU' : 'en-US';

  const performLookup = useCallback(
    async (raw: string, updateUrl = true) => {
      const normalized = normalizePublicCode(raw);
      setResult(null);
      setErrorState(null);

      if (!isValidPublicCode(normalized)) {
        setErrorState('invalid');
        return;
      }

      if (updateUrl) {
        const nextUrl = `/track?code=${encodeURIComponent(normalized)}`;
        window.history.replaceState({}, '', nextUrl);
      }

      setLoading(true);
      try {
        const found = await trackRequest(normalized);
        setResult(found);
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.status === 400) {
            setErrorState('invalid');
          } else if (err.status === 404) {
            setErrorState('not_found');
          } else {
            setErrorState('server_error');
          }
        } else {
          setErrorState('server_error');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialCode && initialCode.trim().length > 0) {
      setCodeInput(initialCode);
      void performLookup(initialCode, false);
    }
  }, [initialCode, performLookup]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void performLookup(codeInput, true);
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onToast('success', t.home.copied);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      onToast('error', t.common.unexpectedError);
    }
  }

  return (
    <section className="mx-auto max-w-3xl px-5 py-12 sm:px-8 lg:py-16">
      <div className="space-y-3">
        <p className="text-[13px] font-medium tracking-wide text-[#164E33]">
          {t.track.eyebrow}
        </p>
        <h1 className="font-display text-3xl font-medium tracking-tight text-[#1A1D1B] text-balance sm:text-4xl">
          {t.track.title}
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-[#5C615D]">
          {t.track.subtitle}
        </p>
      </div>

      {/* Lookup Bar */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-8 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-6"
      >
        <label htmlFor="track-code-input" className="block text-sm font-semibold text-[#1A1D1B]">
          {t.track.inputLabel}
        </label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <input
            id="track-code-input"
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value.toUpperCase());
              if (errorState === 'invalid') setErrorState(null);
            }}
            placeholder={t.track.inputPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="min-h-[44px] flex-1 rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-2.5 font-mono text-sm tracking-wider text-[#1A1D1B] placeholder:text-[#868B87] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[#164E33] px-6 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#113D28] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{t.track.searching}</span>
              </>
            ) : (
              <>
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>{t.track.searchButton}</span>
              </>
            )}
          </button>
        </div>
        <p className="mt-2.5 text-xs text-[#5C615D]">{t.track.idleHint}</p>
      </form>

      {/* Error States */}
      {errorState === 'invalid' && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] p-5 text-sm text-[#8B2121]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t.track.invalidCodeError}</span>
        </div>
      )}

      {errorState === 'not_found' && (
        <div
          role="status"
          className="mt-6 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-6"
        >
          <h2 className="font-display text-lg font-medium text-[#1A1D1B]">
            {t.track.notFoundTitle}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5C615D]">
            {t.track.notFoundBody}
          </p>
        </div>
      )}

      {errorState === 'server_error' && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-[2px] border border-[#EAD6A8] bg-[#FDF8EC] p-6 text-[#7D4E10]"
        >
          <ServerCrash className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-medium">{t.track.serverUnavailableTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed">{t.track.serverUnavailableBody}</p>
          </div>
        </div>
      )}

      {/* Matching Request Record */}
      {result && !loading && (
        <article className="mt-8 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF]">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD8CE] px-6 py-5 sm:px-8">
            <div className="flex flex-wrap items-center gap-3">
              <code className="font-mono text-lg font-semibold tracking-wider text-[#1A1D1B]">
                {result.publicCode}
              </code>
              <button
                type="button"
                onClick={() => handleCopyCode(result.publicCode)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#1A1D1B] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#164E33]" aria-hidden="true" />
                    <span>{t.home.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#5C615D]" aria-hidden="true" />
                    <span>{t.track.copyCode}</span>
                  </>
                )}
              </button>
            </div>

            <StatusBadge status={result.status} label={t.statuses[result.status]} />
          </div>

          {/* Structured Registry Metadata Strip */}
          <dl className="grid grid-cols-1 divide-y divide-[#DCD8CE] border-b border-[#DCD8CE] bg-[#FAF9F6] text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-6 py-3.5 sm:px-8">
              <dt className="text-[#5C615D]">{t.home.categoryLabel}</dt>
              <dd className="mt-0.5 font-semibold text-[#1A1D1B]">
                {t.categories[result.category]}
              </dd>
            </div>
            <div className="px-6 py-3.5">
              <dt className="text-[#5C615D]">{t.track.roomPrefix}</dt>
              <dd className="mt-0.5 font-semibold text-[#1A1D1B]">
                {result.room ? result.room : t.track.noRoom}
              </dd>
            </div>
            <div className="px-6 py-3.5 sm:px-8">
              <dt className="text-[#5C615D]">{t.track.submittedOn}</dt>
              <dd className="mt-0.5 font-mono font-medium text-[#1A1D1B] tabular-nums">
                {formatDateTime(result.createdAt, locale)}
              </dd>
            </div>
          </dl>

          <div className="space-y-6 p-6 sm:p-8">
            {/* Description */}
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
                {t.track.descriptionHeading}
              </h2>
              <p className="whitespace-pre-wrap text-base leading-relaxed text-[#1A1D1B]">
                {result.description}
              </p>
            </div>

            {/* Rejection Reason (when rejected) */}
            {result.status === 'REJECTED' && result.rejectionReason && (
              <div className="rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] p-4 sm:p-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#8B2121]">
                  {t.track.rejectionReasonHeading}
                </h2>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#6E1A1A]">
                  {result.rejectionReason}
                </p>
              </div>
            )}

            {/* Moderator Reply */}
            <div className="rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] p-4 sm:p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
                {t.track.moderatorReplyHeading}
              </h2>
              {result.moderatorReply ? (
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#1A1D1B]">
                  {result.moderatorReply}
                </p>
              ) : (
                <p className="mt-1.5 text-sm italic text-[#5C615D]">{t.track.noReplyYet}</p>
              )}
            </div>

            {/* Chronological Status Timeline */}
            <div className="border-t border-[#DCD8CE] pt-6">
              <h2 className="mb-5 text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
                {t.track.timelineHeading}
              </h2>
              <StatusTimeline
                entries={result.statusHistory}
                statusLabels={t.statuses}
                locale={locale}
              />
            </div>
          </div>
        </article>
      )}
    </section>
  );
}
