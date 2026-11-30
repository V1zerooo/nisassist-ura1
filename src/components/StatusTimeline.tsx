import type { RequestStatus, StatusHistoryEntry } from '../../shared/types.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface StatusTimelineProps {
  entries: StatusHistoryEntry[];
  statusLabels: Record<RequestStatus, string>;
  locale: string;
}

export function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function StatusTimeline({ entries, statusLabels, locale }: StatusTimelineProps) {
  if (!entries.length) {
    return null;
  }

  return (
    <ol className="relative space-y-6 pl-7">
      <div
        aria-hidden="true"
        className="absolute bottom-2 left-[5px] top-2 w-px bg-[#DCD8CE]"
      />
      {entries.map((entry, idx) => {
        const isLatest = idx === entries.length - 1;
        return (
          <li key={`${entry.status}-${entry.timestamp}-${idx}`} className="relative">
            <span
              aria-hidden="true"
              className={`absolute -left-7 top-1.5 h-[11px] w-[11px] rounded-[1px] border ${
                isLatest
                  ? 'border-[#164E33] bg-[#164E33]'
                  : 'border-[#9BA19C] bg-[#FFFFFF]'
              }`}
            />
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <StatusBadge status={entry.status} label={statusLabels[entry.status]} />
              <time
                dateTime={entry.timestamp}
                className="font-mono text-xs text-[#5C615D] tabular-nums"
              >
                {formatDateTime(entry.timestamp, locale)}
              </time>
            </div>
            {entry.note && (
              <p className="mt-2 text-sm leading-relaxed text-[#1A1D1B]">{entry.note}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
