export const ALLOWED_CATEGORIES = [
  'Equipment',
  'Classroom',
  'Cafeteria',
  'Idea',
  'Other',
] as const;

export type RequestCategory = (typeof ALLOWED_CATEGORIES)[number];

export const REQUEST_STATUSES = [
  'NEW',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
] as const;

export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_ROOM_LENGTH = 60;
export const MAX_MODERATOR_REPLY_LENGTH = 2000;
export const MAX_REJECTION_REASON_LENGTH = 1000;
export const RATE_LIMIT_MAX_SUBMISSIONS = 3;
export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export const PUBLIC_CODE_REGEX = /^URA-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export const ALLOWED_STATUS_TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  NEW: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED', 'REJECTED'],
  RESOLVED: [],
  REJECTED: [],
};

export interface StatusHistoryEntry {
  status: RequestStatus;
  timestamp: string;
  note?: string;
}

export interface SupportRequest {
  publicCode: string;
  category: RequestCategory;
  description: string;
  room: string | null;
  status: RequestStatus;
  moderatorReply: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface RequestCounts {
  total: number;
  new: number;
  inProgress: number;
  resolved: number;
  rejected: number;
}

export function isValidCategory(value: unknown): value is RequestCategory {
  return typeof value === 'string' && (ALLOWED_CATEGORIES as readonly string[]).includes(value);
}

export function isValidStatus(value: unknown): value is RequestStatus {
  return typeof value === 'string' && (REQUEST_STATUSES as readonly string[]).includes(value);
}

export function isValidPublicCode(value: unknown): value is string {
  return typeof value === 'string' && PUBLIC_CODE_REGEX.test(value.trim().toUpperCase());
}

export function normalizePublicCode(value: string): string {
  return value.trim().toUpperCase();
}

export function isValidStatusTransition(from: RequestStatus, to: RequestStatus): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

export interface ValidatedSubmission {
  category: RequestCategory;
  description: string;
  room: string | null;
}

export function validateSubmissionInput(
  payload: unknown
): { ok: true; data: ValidatedSubmission } | { ok: false; error: string; field?: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Invalid request payload.' };
  }

  const record = payload as Record<string, unknown>;
  if (!isValidCategory(record.category)) {
    return { ok: false, error: 'Please select a valid category.', field: 'category' };
  }

  if (typeof record.description !== 'string') {
    return { ok: false, error: 'Description is required.', field: 'description' };
  }

  const description = record.description.trim();
  if (description.length === 0) {
    return { ok: false, error: 'Description cannot be empty.', field: 'description' };
  }
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`,
      field: 'description',
    };
  }

  let room: string | null = null;
  if (record.room !== undefined && record.room !== null) {
    if (typeof record.room !== 'string') {
      return { ok: false, error: 'Room must be text.', field: 'room' };
    }
    const trimmedRoom = record.room.trim();
    if (trimmedRoom.length > MAX_ROOM_LENGTH) {
      return {
        ok: false,
        error: `Room cannot exceed ${MAX_ROOM_LENGTH} characters.`,
        field: 'room',
      };
    }
    room = trimmedRoom.length > 0 ? trimmedRoom : null;
  }

  return {
    ok: true,
    data: {
      category: record.category,
      description,
      room,
    },
  };
}

export interface ValidatedModeratorUpdate {
  status: RequestStatus;
  moderatorReply: string | null;
  rejectionReason: string | null;
}

export function validateModeratorUpdateInput(
  currentStatus: RequestStatus,
  payload: unknown
): { ok: true; data: ValidatedModeratorUpdate } | { ok: false; error: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Invalid update payload.' };
  }

  const record = payload as Record<string, unknown>;
  const targetStatus = record.status !== undefined ? record.status : currentStatus;

  if (!isValidStatus(targetStatus)) {
    return { ok: false, error: 'Invalid status value.' };
  }

  if (!isValidStatusTransition(currentStatus, targetStatus)) {
    return {
      ok: false,
      error: `Invalid workflow transition from ${currentStatus} to ${targetStatus}.`,
    };
  }

  let moderatorReply: string | null = null;
  if (record.moderatorReply !== undefined && record.moderatorReply !== null) {
    if (typeof record.moderatorReply !== 'string') {
      return { ok: false, error: 'Moderator reply must be text.' };
    }
    const trimmedReply = record.moderatorReply.trim();
    if (trimmedReply.length > MAX_MODERATOR_REPLY_LENGTH) {
      return {
        ok: false,
        error: `Moderator reply cannot exceed ${MAX_MODERATOR_REPLY_LENGTH} characters.`,
      };
    }
    moderatorReply = trimmedReply.length > 0 ? trimmedReply : null;
  }

  let rejectionReason: string | null = null;
  if (record.rejectionReason !== undefined && record.rejectionReason !== null) {
    if (typeof record.rejectionReason !== 'string') {
      return { ok: false, error: 'Rejection reason must be text.' };
    }
    const trimmedReason = record.rejectionReason.trim();
    if (trimmedReason.length > MAX_REJECTION_REASON_LENGTH) {
      return {
        ok: false,
        error: `Rejection reason cannot exceed ${MAX_REJECTION_REASON_LENGTH} characters.`,
      };
    }
    rejectionReason = trimmedReason.length > 0 ? trimmedReason : null;
  }

  if (targetStatus === 'REJECTED' && (!rejectionReason || rejectionReason.length === 0)) {
    return {
      ok: false,
      error: 'A non-empty rejection reason is required when rejecting a request.',
    };
  }

  if (targetStatus !== 'REJECTED') {
    rejectionReason = null;
  }

  return {
    ok: true,
    data: {
      status: targetStatus,
      moderatorReply,
      rejectionReason,
    },
  };
}
