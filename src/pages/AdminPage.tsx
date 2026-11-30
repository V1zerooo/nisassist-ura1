import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ServerCrash,
  X,
} from 'lucide-react';
import {
  ALLOWED_STATUS_TRANSITIONS,
  MAX_MODERATOR_REPLY_LENGTH,
  MAX_REJECTION_REASON_LENGTH,
  type RequestCounts,
  type RequestStatus,
  type SupportRequest,
} from '../../shared/types.ts';
import {
  ApiClientError,
  fetchAdminRequests,
  getAdminSession,
  loginAdmin,
  logoutAdmin,
  setupAdminPassword,
  updateAdminRequest,
} from '../api.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatDateTime, StatusTimeline } from '../components/StatusTimeline.tsx';
import type { Language, Translations } from '../i18n.ts';

interface AdminPageProps {
  t: Translations;
  language: Language;
  onToast: (type: 'success' | 'error', message: string) => void;
}

type StatusFilter = 'ALL' | RequestStatus;

interface PendingConfirm {
  targetStatus: RequestStatus;
  destructive: boolean;
  body: string;
}

export function AdminPage({ t, language, onToast }: AdminPageProps) {
  const [sessionLoading, setSessionLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [counts, setCounts] = useState<RequestCounts>({
    total: 0,
    new: 0,
    inProgress: 0,
    resolved: 0,
    rejected: 0,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedRequest, setSelectedRequest] = useState<SupportRequest | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [rejectionDraft, setRejectionDraft] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const locale = language === 'kk' ? 'kk-KZ' : language === 'ru' ? 'ru-RU' : 'en-US';

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    setRequestsError(null);
    try {
      const data = await fetchAdminRequests();
      setRequests(data.requests);
      setCounts(data.counts);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setAuthenticated(false);
        return;
      }
      setRequestsError(err instanceof Error ? err.message : t.common.unexpectedError);
    } finally {
      setLoadingRequests(false);
    }
  }, [t.common.unexpectedError]);

  const checkSession = useCallback(async () => {
    setSessionLoading(true);
    setSessionError(null);
    try {
      const session = await getAdminSession();
      setAuthenticated(session.authenticated);
      setNeedsSetup(session.needsSetup);
      if (session.authenticated) {
        await loadRequests();
      }
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : t.common.unexpectedError);
    } finally {
      setSessionLoading(false);
    }
  }, [loadRequests, t.common.unexpectedError]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (!password) return;
    setAuthSubmitting(true);
    try {
      await loginAdmin(password);
      setPassword('');
      setAuthenticated(true);
      await loadRequests();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : t.common.unexpectedError);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleSetupSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (password.length < 8) {
      setAuthError(t.admin.passwordMinLength);
      return;
    }
    if (password !== confirmPassword) {
      setAuthError(t.admin.passwordMismatch);
      return;
    }

    setAuthSubmitting(true);
    try {
      await setupAdminPassword(password);
      setPassword('');
      setConfirmPassword('');
      setNeedsSetup(false);
      setAuthenticated(true);
      await loadRequests();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : t.common.unexpectedError);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await logoutAdmin();
      setAuthenticated(false);
      setSelectedRequest(null);
      setRequests([]);
      onToast('success', t.admin.loggedOutToast);
    } catch {
      onToast('error', t.common.unexpectedError);
    }
  }

  function openDrawer(req: SupportRequest) {
    setSelectedRequest(req);
    setReplyDraft(req.moderatorReply ?? '');
    setRejectionDraft(req.rejectionReason ?? '');
    setShowRejectInput(req.status === 'REJECTED');
    setDrawerError(null);
  }

  async function commitUpdate(targetStatus: RequestStatus) {
    if (!selectedRequest) return;
    setSavingUpdate(true);
    setDrawerError(null);
    try {
      const updated = await updateAdminRequest(selectedRequest.publicCode, {
        status: targetStatus,
        moderatorReply: replyDraft.trim() || null,
        rejectionReason: targetStatus === 'REJECTED' ? rejectionDraft.trim() : null,
      });

      setRequests((prev) => {
        const nextList = prev.map((item) =>
          item.publicCode === updated.publicCode ? updated : item
        );
        const nextCounts = nextList.reduce<RequestCounts>(
          (acc, item) => {
            acc.total += 1;
            if (item.status === 'NEW') acc.new += 1;
            if (item.status === 'IN_PROGRESS') acc.inProgress += 1;
            if (item.status === 'RESOLVED') acc.resolved += 1;
            if (item.status === 'REJECTED') acc.rejected += 1;
            return acc;
          },
          { total: 0, new: 0, inProgress: 0, resolved: 0, rejected: 0 }
        );
        setCounts(nextCounts);
        return nextList;
      });
      setSelectedRequest(updated);
      setPendingConfirm(null);
      setShowRejectInput(updated.status === 'REJECTED');
      onToast('success', t.admin.updatedSuccess);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setAuthenticated(false);
        setSelectedRequest(null);
        setPendingConfirm(null);
        return;
      }
      setDrawerError(err instanceof Error ? err.message : t.common.unexpectedError);
      setPendingConfirm(null);
    } finally {
      setSavingUpdate(false);
    }
  }

  function requestStatusTransition(targetStatus: RequestStatus) {
    if (!selectedRequest) return;
    setDrawerError(null);

    if (targetStatus === 'REJECTED') {
      if (!showRejectInput) {
        setShowRejectInput(true);
        return;
      }
      if (rejectionDraft.trim().length === 0) {
        setDrawerError(t.admin.rejectionRequiredError);
        return;
      }
    }

    const body =
      targetStatus === 'IN_PROGRESS'
        ? t.admin.confirmInProgressBody
        : targetStatus === 'RESOLVED'
          ? t.admin.confirmResolveBody
          : t.admin.confirmRejectBody;

    setPendingConfirm({
      targetStatus,
      destructive: targetStatus === 'REJECTED',
      body,
    });
  }

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return requests.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (q && !item.publicCode.toUpperCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [requests, statusFilter, searchQuery]);

  if (sessionLoading) {
    return (
      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
        <div className="flex items-center gap-3 text-sm text-[#5C615D]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>{t.common.loading}</span>
        </div>
      </section>
    );
  }

  if (sessionError) {
    return (
      <section className="mx-auto max-w-2xl px-5 py-14 sm:px-8">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[2px] border border-[#EAD6A8] bg-[#FDF8EC] p-6 text-[#7D4E10]"
        >
          <ServerCrash className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-2">
            <h1 className="font-display text-lg font-medium">{t.track.serverUnavailableTitle}</h1>
            <p className="text-sm leading-relaxed">{sessionError}</p>
            <button
              type="button"
              onClick={() => void checkSession()}
              className="mt-2 inline-flex min-h-[38px] items-center gap-2 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#1A1D1B] hover:bg-[#FAF9F6] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.admin.refresh}</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Unauthenticated View
  if (!authenticated) {
    return (
      <section className="mx-auto max-w-md px-5 py-14 sm:px-8">
        <div className="rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-7 sm:p-9">
          <div className="border-b border-[#DCD8CE] pb-5">
            <p className="text-[13px] font-medium tracking-wide text-[#164E33]">
              {t.admin.eyebrow}
            </p>
            <h1 className="mt-1 font-display text-2xl font-medium text-[#1A1D1B]">
              {needsSetup ? t.admin.setupTitle : t.admin.loginTitle}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5C615D]">
              {needsSetup ? t.admin.setupSubtitle : t.admin.loginSubtitle}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] px-3.5 py-3 text-sm text-[#8B2121]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          {needsSetup ? (
            <form onSubmit={handleSetupSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="setup-password"
                  className="block text-sm font-semibold text-[#1A1D1B]"
                >
                  {t.admin.passwordLabel}
                </label>
                <input
                  id="setup-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A1D1B] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-confirm-password"
                  className="block text-sm font-semibold text-[#1A1D1B]"
                >
                  {t.admin.confirmPasswordLabel}
                </label>
                <input
                  id="setup-confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A1D1B] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              <p className="text-xs leading-relaxed text-[#5C615D]">{t.admin.setupHint}</p>

              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#164E33] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#113D28] disabled:opacity-60 cursor-pointer"
              >
                {authSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{t.admin.creatingPassword}</span>
                  </>
                ) : (
                  <span>{t.admin.createPasswordButton}</span>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-semibold text-[#1A1D1B]"
                >
                  {t.admin.passwordLabel}
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#1A1D1B] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#164E33] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#113D28] disabled:opacity-60 cursor-pointer"
              >
                {authSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>{t.admin.signingIn}</span>
                  </>
                ) : (
                  <span>{t.admin.signInButton}</span>
                )}
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

  const filterTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'ALL', label: t.admin.filterAll, count: counts.total },
    { key: 'NEW', label: t.statuses.NEW, count: counts.new },
    { key: 'IN_PROGRESS', label: t.statuses.IN_PROGRESS, count: counts.inProgress },
    { key: 'RESOLVED', label: t.statuses.RESOLVED, count: counts.resolved },
    { key: 'REJECTED', label: t.statuses.REJECTED, count: counts.rejected },
  ];

  const allowedTransitions = selectedRequest
    ? ALLOWED_STATUS_TRANSITIONS[selectedRequest.status]
    : [];

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      {/* Header Row */}
      <div className="flex flex-col gap-4 border-b border-[#DCD8CE] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-medium tracking-wide text-[#164E33]">
            {t.admin.eyebrow}
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#1A1D1B]">
            {t.admin.title}
          </h1>
          <p className="mt-1 text-sm text-[#5C615D]">{t.admin.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadRequests()}
            disabled={loadingRequests}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#1A1D1B] hover:bg-[#F3F1EC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingRequests ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{t.admin.refresh}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#1A1D1B] hover:border-[#E7C2C2] hover:bg-[#FBF1F1] hover:text-[#8B2121] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t.admin.logout}</span>
          </button>
        </div>
      </div>

      {/* 5-Metric Summary Strip */}
      <div className="mt-6 grid grid-cols-2 gap-px border border-[#DCD8CE] bg-[#DCD8CE] sm:grid-cols-5 rounded-[2px] overflow-hidden">
        {[
          { label: t.admin.kpiTotal, value: counts.total, accent: 'text-[#1A1D1B]', span: 'col-span-2 sm:col-span-1' },
          { label: t.admin.kpiNew, value: counts.new, accent: 'text-[#1E3A6E]', span: '' },
          { label: t.admin.kpiInProgress, value: counts.inProgress, accent: 'text-[#7D4E10]', span: '' },
          { label: t.admin.kpiResolved, value: counts.resolved, accent: 'text-[#164E33]', span: '' },
          { label: t.admin.kpiRejected, value: counts.rejected, accent: 'text-[#8B2121]', span: '' },
        ].map((kpi) => (
          <div key={kpi.label} className={`bg-[#FFFFFF] p-4 sm:px-5 sm:py-4 ${kpi.span}`}>
            <p className="text-xs font-medium text-[#5C615D]">{kpi.label}</p>
            <p className={`mt-1 font-display text-3xl font-medium tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filter Underline Tabs & Search */}
      <div className="mt-8 flex flex-col gap-4 border-b border-[#DCD8CE] pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter requests by status"
          className="flex flex-wrap items-center gap-x-5 gap-y-2"
        >
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
                className={`border-b-2 pb-1.5 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#164E33] font-semibold text-[#164E33]'
                    : 'border-transparent font-medium text-[#5C615D] hover:text-[#1A1D1B]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-1.5 font-mono text-xs tabular-nums opacity-75">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C615D]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.admin.searchPlaceholder}
            aria-label={t.admin.searchPlaceholder}
            className="min-h-[40px] w-full rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] pl-9 pr-3.5 font-mono text-xs text-[#1A1D1B] placeholder:font-sans placeholder:text-[#868B87] focus:border-[#164E33] focus:outline-none"
          />
        </div>
      </div>

      {/* Requests Error State */}
      {requestsError && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] p-4 text-sm text-[#8B2121]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{requestsError}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loadingRequests && requests.length === 0 ? (
        <div className="mt-6 space-y-2 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-4">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-12 animate-pulse bg-[#F3F1EC]" />
          ))}
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="mt-6 rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-10 text-center">
          <h2 className="font-display text-lg font-medium text-[#1A1D1B]">
            {t.admin.emptyTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[#5C615D]">{t.admin.emptyBody}</p>
          {(statusFilter !== 'ALL' || searchQuery.trim().length > 0) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
              className="mt-4 inline-flex min-h-[38px] items-center rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-4 py-1.5 text-xs font-semibold text-[#1A1D1B] hover:bg-[#F3F1EC] cursor-pointer"
            >
              {t.admin.clearFilters}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="mt-6 hidden overflow-x-auto rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DCD8CE] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
                  <th className="px-4 py-3.5">{t.admin.colCode}</th>
                  <th className="px-4 py-3.5">{t.admin.colCategory}</th>
                  <th className="px-4 py-3.5">{t.admin.colSummary}</th>
                  <th className="px-4 py-3.5">{t.admin.colStatus}</th>
                  <th className="px-4 py-3.5">{t.admin.colDate}</th>
                  <th className="px-4 py-3.5 text-right">{t.admin.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD8CE]">
                {filteredRequests.map((item) => (
                  <tr
                    key={item.publicCode}
                    onClick={() => openDrawer(item)}
                    className="cursor-pointer transition-colors hover:bg-[#FAF9F6]"
                  >
                    <td className="px-4 py-4 font-mono text-xs font-semibold text-[#1A1D1B] whitespace-nowrap">
                      {item.publicCode}
                    </td>
                    <td className="px-4 py-4 text-xs font-medium text-[#1A1D1B] whitespace-nowrap">
                      <span>{t.categories[item.category]}</span>
                      {item.room && (
                        <span className="mt-0.5 block text-[#5C615D]">{item.room}</span>
                      )}
                    </td>
                    <td className="max-w-md px-4 py-4 text-sm text-[#1A1D1B]">
                      <p className="line-clamp-2 leading-snug">{item.description}</p>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <StatusBadge status={item.status} label={t.statuses[item.status]} />
                    </td>
                    <td className="px-4 py-4 font-mono text-xs text-[#5C615D] tabular-nums whitespace-nowrap">
                      {formatDateTime(item.createdAt, locale)}
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrawer(item);
                        }}
                        className="min-h-[34px] rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#164E33] hover:bg-[#EEF5F0] cursor-pointer"
                      >
                        {t.admin.reviewButton}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="mt-6 space-y-3 md:hidden">
            {filteredRequests.map((item) => (
              <div
                key={item.publicCode}
                className="rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-xs font-semibold text-[#1A1D1B]">
                    {item.publicCode}
                  </code>
                  <StatusBadge status={item.status} label={t.statuses[item.status]} />
                </div>
                <p className="mt-2 text-xs text-[#5C615D]">
                  {t.categories[item.category]}
                  {item.room ? ` · ${item.room}` : ''} ·{' '}
                  <span className="tabular-nums">{formatDateTime(item.createdAt, locale)}</span>
                </p>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#1A1D1B]">
                  {item.description}
                </p>
                <button
                  type="button"
                  onClick={() => openDrawer(item)}
                  className="mt-3 min-h-[42px] w-full rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#164E33] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  {t.admin.reviewButton}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Moderator Detail Slide-Over Sheet */}
      {selectedRequest && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[#1A1D1B]/35"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
        >
          <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-[#DCD8CE] bg-[#FFFFFF] p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#DCD8CE] pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
                  {t.admin.drawerTitle}
                </p>
                <h2
                  id="drawer-title"
                  className="mt-1 font-mono text-xl font-semibold text-[#1A1D1B]"
                >
                  {selectedRequest.publicCode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                aria-label={t.admin.closeDrawer}
                className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#DCD8CE] text-[#5C615D] hover:text-[#1A1D1B] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <StatusBadge
                status={selectedRequest.status}
                label={t.statuses[selectedRequest.status]}
              />
              <span className="text-xs text-[#5C615D]">
                {t.categories[selectedRequest.category]}
                {selectedRequest.room ? ` · ${selectedRequest.room}` : ''} ·{' '}
                <span className="tabular-nums">
                  {formatDateTime(selectedRequest.createdAt, locale)}
                </span>
              </span>
            </div>

            {/* Full Description */}
            <div className="mt-5 rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] p-4 sm:p-5">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#1A1D1B]">
                {selectedRequest.description}
              </p>
            </div>

            {drawerError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] px-3.5 py-2.5 text-sm text-[#8B2121]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{drawerError}</span>
              </div>
            )}

            {/* Moderator Reply Editor */}
            <div className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="moderator-reply-input"
                  className="block text-sm font-semibold text-[#1A1D1B]"
                >
                  {t.admin.replyLabel}
                </label>
                <textarea
                  id="moderator-reply-input"
                  rows={3}
                  value={replyDraft}
                  maxLength={MAX_MODERATOR_REPLY_LENGTH}
                  disabled={
                    selectedRequest.status === 'RESOLVED' ||
                    selectedRequest.status === 'REJECTED'
                  }
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={t.admin.replyPlaceholder}
                  className="mt-1.5 block w-full rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#1A1D1B] disabled:bg-[#F3F1EC] disabled:text-[#5C615D] focus:border-[#164E33] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              {(showRejectInput || selectedRequest.status === 'REJECTED') && (
                <div>
                  <label
                    htmlFor="rejection-reason-input"
                    className="block text-sm font-semibold text-[#8B2121]"
                  >
                    {t.admin.rejectionReasonLabel}
                  </label>
                  <textarea
                    id="rejection-reason-input"
                    rows={3}
                    value={rejectionDraft}
                    maxLength={MAX_REJECTION_REASON_LENGTH}
                    disabled={selectedRequest.status === 'REJECTED'}
                    onChange={(e) => {
                      setRejectionDraft(e.target.value);
                      if (drawerError) setDrawerError(null);
                    }}
                    placeholder={t.admin.rejectionReasonPlaceholder}
                    className="mt-1.5 block w-full rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] px-3.5 py-2.5 text-sm text-[#1A1D1B] focus:border-[#8B2121] focus:outline-none"
                  />
                </div>
              )}

              {/* Workflow Action Controls */}
              {allowedTransitions.length === 0 ? (
                <p className="rounded-[2px] border border-[#DCD8CE] bg-[#FAF9F6] px-4 py-3 text-xs text-[#5C615D]">
                  {t.admin.terminalLockedNote}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingUpdate}
                    onClick={() => void commitUpdate(selectedRequest.status)}
                    className="min-h-[40px] rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#1A1D1B] hover:bg-[#F3F1EC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {t.admin.saveReplyOnly}
                  </button>

                  {allowedTransitions.includes('IN_PROGRESS') && (
                    <button
                      type="button"
                      disabled={savingUpdate}
                      onClick={() => requestStatusTransition('IN_PROGRESS')}
                      className="min-h-[40px] rounded-[2px] bg-[#164E33] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#113D28] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {t.admin.moveToInProgress}
                    </button>
                  )}

                  {allowedTransitions.includes('RESOLVED') && (
                    <button
                      type="button"
                      disabled={savingUpdate}
                      onClick={() => requestStatusTransition('RESOLVED')}
                      className="min-h-[40px] rounded-[2px] bg-[#164E33] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#113D28] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {t.admin.markResolved}
                    </button>
                  )}

                  {allowedTransitions.includes('REJECTED') && (
                    <button
                      type="button"
                      disabled={savingUpdate}
                      onClick={() => requestStatusTransition('REJECTED')}
                      className="min-h-[40px] rounded-[2px] border border-[#E7C2C2] bg-[#FBF1F1] px-4 py-2 text-xs font-semibold text-[#8B2121] hover:bg-[#F6E2E2] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {t.admin.rejectRequest}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Timeline */}
            <div className="mt-8 border-t border-[#DCD8CE] pt-6">
              <h3 className="mb-5 text-xs font-semibold uppercase tracking-wider text-[#5C615D]">
                {t.track.timelineHeading}
              </h3>
              <StatusTimeline
                entries={selectedRequest.statusHistory}
                statusLabels={t.statuses}
                locale={locale}
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={pendingConfirm !== null}
        title={t.admin.confirmTitle}
        body={pendingConfirm?.body ?? ''}
        cancelLabel={t.admin.confirmCancel}
        confirmLabel={t.admin.confirmProceed}
        destructive={pendingConfirm?.destructive ?? false}
        busy={savingUpdate}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (pendingConfirm) {
            void commitUpdate(pendingConfirm.targetStatus);
          }
        }}
      />
    </section>
  );
}
