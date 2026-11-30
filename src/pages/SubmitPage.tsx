import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Copy, AlertCircle, Loader2 } from 'lucide-react';
import {
  ALLOWED_CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
  MAX_ROOM_LENGTH,
  type RequestCategory,
  type SupportRequest,
} from '../../shared/types.ts';
import { ApiClientError, submitRequest } from '../api.ts';
import type { Translations } from '../i18n.ts';

interface SubmitPageProps {
  t: Translations;
  onNavigate: (path: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function SubmitPage({ t, onNavigate, onToast }: SubmitPageProps) {
  const [category, setCategory] = useState<RequestCategory>('Equipment');
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdRequest, setCreatedRequest] = useState<SupportRequest | null>(null);
  const [copied, setCopied] = useState(false);

  const trimmedLength = description.trim().length;
  const charCount = description.length;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (trimmedLength === 0) {
      setErrorMessage(t.home.errorRequiredDescription);
      return;
    }
    if (trimmedLength > MAX_DESCRIPTION_LENGTH) {
      setErrorMessage(t.home.errorTooLong);
      return;
    }

    setSubmitting(true);
    try {
      const saved = await submitRequest({
        category,
        description: description.trim(),
        room: room.trim(),
      });
      setCreatedRequest(saved);
      setDescription('');
      setRoom('');
      setCopied(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(t.common.unexpectedError);
      }
    } finally {
      setSubmitting(false);
    }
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

  function handleResetForAnother() {
    setCreatedRequest(null);
    setErrorMessage(null);
    setCopied(false);
  }

  return (
    <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-16">
        {/* Left Column: Institutional Context & Guidance */}
        <div className="space-y-8 lg:col-span-5">
          <div className="space-y-4">
            <p className="text-[13px] font-medium tracking-wide text-[#164E33]">
              {t.home.identity}
            </p>
            <h1 className="font-display text-3xl font-medium leading-[1.14] tracking-tight text-[#1A1D1B] text-balance sm:text-[40px]">
              {t.home.headline}
            </h1>
            <p className="max-w-md text-base leading-relaxed text-[#5C615D]">
              {t.home.supporting}
            </p>
          </div>

          <div className="border-t border-[#DCD8CE] pt-6">
            <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
              {t.home.guideTitle}
            </h2>
            <ol className="mt-4 divide-y divide-[#DCD8CE]">
              <li className="py-4 first:pt-0">
                <p className="text-sm font-semibold text-[#1A1D1B]">{t.home.step1Title}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#5C615D]">{t.home.step1Desc}</p>
              </li>
              <li className="py-4">
                <p className="text-sm font-semibold text-[#1A1D1B]">{t.home.step2Title}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#5C615D]">{t.home.step2Desc}</p>
              </li>
              <li className="py-4 last:pb-0">
                <p className="text-sm font-semibold text-[#1A1D1B]">{t.home.step3Title}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#5C615D]">{t.home.step3Desc}</p>
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCD8CE] pt-5 text-sm">
            <span className="text-[#5C615D]">{t.home.haveCodePrompt}</span>
            <a
              href="/track"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/track');
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#164E33] hover:underline underline-offset-4 whitespace-nowrap"
            >
              <span>{t.home.goToTrack}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Right Column: Clean Submission Sheet or Official Confirmation Receipt */}
        <div className="lg:col-span-7">
          {createdRequest ? (
            <div className="rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-7 sm:p-10">
              <div className="border-b border-[#DCD8CE] pb-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#164E33]">
                  {t.home.trackingCodeLabel}
                </p>
                <h2 className="mt-1 font-display text-2xl font-medium text-[#1A1D1B]">
                  {t.home.successTitle}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5C615D]">
                  {t.home.successSubtitle}
                </p>
              </div>

              <div className="mt-6 border border-[#DCD8CE] bg-[#F3F1EC] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <code className="font-mono text-2xl font-semibold tracking-wider text-[#1A1D1B] sm:text-3xl">
                    {createdRequest.publicCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(createdRequest.publicCode)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#1A1D1B] hover:bg-[#FAF9F6] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4 text-[#164E33]" aria-hidden="true" />
                        <span>{t.home.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 text-[#5C615D]" aria-hidden="true" />
                        <span>{t.home.copyCode}</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#5C615D]">
                  {t.home.saveNotice}
                </p>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(`/track?code=${encodeURIComponent(createdRequest.publicCode)}`)
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#164E33] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#113D28] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{t.home.trackNowButton}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleResetForAnother}
                  className="inline-flex min-h-[44px] items-center rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#1A1D1B] hover:bg-[#F3F1EC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t.home.submitAnother}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-7 sm:p-10"
            >
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-medium text-[#1A1D1B]">
                  {t.home.formTitle}
                </h2>
                <p className="text-sm text-[#5C615D]">{t.home.formSubtitle}</p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-6 flex items-start gap-2.5 rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] px-4 py-3 text-sm text-[#8B2121]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="mt-7 space-y-6">
                {/* Category Selector */}
                <div>
                  <span
                    id="category-label"
                    className="block text-sm font-semibold text-[#1A1D1B]"
                  >
                    {t.home.categoryLabel}
                  </span>
                  <div
                    role="radiogroup"
                    aria-labelledby="category-label"
                    className="mt-2.5 flex flex-wrap gap-2"
                  >
                    {ALLOWED_CATEGORIES.map((cat) => {
                      const active = category === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setCategory(cat)}
                          className={`min-h-[40px] rounded-[2px] border px-3.5 py-2 text-sm transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-[#164E33] bg-[#EEF5F0] font-semibold text-[#164E33]'
                              : 'border-[#DCD8CE] bg-[#FAF9F6] font-medium text-[#1A1D1B] hover:border-[#9BA19C]'
                          }`}
                        >
                          {t.categories[cat]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Room / Location (Optional) */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="request-room"
                      className="block text-sm font-semibold text-[#1A1D1B]"
                    >
                      {t.home.roomLabel}
                    </label>
                    <span className="text-xs text-[#5C615D]">{t.home.roomOptional}</span>
                  </div>
                  <input
                    id="request-room"
                    type="text"
                    value={room}
                    maxLength={MAX_ROOM_LENGTH}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder={t.home.roomPlaceholder}
                    className="mt-2 block min-h-[44px] w-full rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1A1D1B] placeholder:text-[#868B87] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>

                {/* Description (Required, max 1000 chars) */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="request-description"
                      className="block text-sm font-semibold text-[#1A1D1B]"
                    >
                      {t.home.descriptionLabel}
                    </label>
                    <span
                      aria-live="polite"
                      className={`font-mono text-xs tabular-nums ${
                        charCount >= 900 ? 'font-semibold text-[#7D4E10]' : 'text-[#5C615D]'
                      }`}
                    >
                      {charCount} / {MAX_DESCRIPTION_LENGTH} {t.home.charactersRemaining}
                    </span>
                  </div>
                  <textarea
                    id="request-description"
                    required
                    rows={5}
                    value={description}
                    maxLength={MAX_DESCRIPTION_LENGTH}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={t.home.descriptionPlaceholder}
                    className="mt-2 block w-full resize-y rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-3 text-sm leading-relaxed text-[#1A1D1B] placeholder:text-[#868B87] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-4 border-t border-[#DCD8CE] pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-[#5C615D]">
                    {t.home.anonymousNote}
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[#164E33] px-6 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#113D28] disabled:opacity-60 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>{t.home.submitting}</span>
                      </>
                    ) : (
                      <span>{t.home.submitButton}</span>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
