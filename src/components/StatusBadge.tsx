import { Check, Clock, CircleDot, X } from 'lucide-react';
import type { RequestStatus } from '../../shared/types.ts';

interface StatusBadgeProps {
  status: RequestStatus;
  label: string;
}

const STATUS_STYLES: Record<
  RequestStatus,
  { container: string; Icon: typeof CircleDot }
> = {
  NEW: {
    container: 'bg-[#F0F5FA] text-[#1E3A6E] border-[#C5D6EB]',
    Icon: CircleDot,
  },
  IN_PROGRESS: {
    container: 'bg-[#FDF8EC] text-[#7D4E10] border-[#EAD6A8]',
    Icon: Clock,
  },
  RESOLVED: {
    container: 'bg-[#EEF5F0] text-[#164E33] border-[#BAD4C4]',
    Icon: Check,
  },
  REJECTED: {
    container: 'bg-[#FBF1F1] text-[#8B2121] border-[#E7C2C2]',
    Icon: X,
  },
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const { container, Icon } = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${container}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
