import type { RequestCategory, RequestCounts, RequestStatus, SupportRequest } from '../shared/types.ts';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly retryAfterMinutes?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterMinutes?: number
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterMinutes = retryAfterMinutes;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiClientError(
      typeof data.error === 'string' ? data.error : 'Request failed.',
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      typeof data.retryAfterMinutes === 'number' ? data.retryAfterMinutes : undefined
    );
  }
  return data as T;
}

const MUTATION_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'NISAssist',
};

export async function submitRequest(payload: {
  category: RequestCategory;
  description: string;
  room: string;
}): Promise<SupportRequest> {
  const res = await fetch('/api/requests', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ request: SupportRequest }>(res);
  return data.request;
}

export async function trackRequest(code: string): Promise<SupportRequest> {
  const res = await fetch(`/api/requests/track/${encodeURIComponent(code.trim())}`, {
    method: 'GET',
    credentials: 'include',
  });
  const data = await parseJson<{ request: SupportRequest }>(res);
  return data.request;
}

export interface AdminSessionStatus {
  authenticated: boolean;
  authMode: 'env' | 'claimed';
  needsSetup: boolean;
  error?: string;
  code?: string;
}

export async function getAdminSession(): Promise<AdminSessionStatus> {
  const res = await fetch('/api/admin/session', {
    method: 'GET',
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as AdminSessionStatus;
  if (!res.ok && res.status !== 503) {
    throw new ApiClientError(data.error || 'Could not check session.', res.status, data.code);
  }
  if (res.status === 503) {
    throw new ApiClientError(data.error || 'Database unavailable.', 503, data.code);
  }
  return data;
}

export async function setupAdminPassword(password: string): Promise<void> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ password }),
  });
  await parseJson<{ authenticated: boolean }>(res);
}

export async function loginAdmin(password: string): Promise<void> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ password }),
  });
  await parseJson<{ authenticated: boolean }>(res);
}

export async function logoutAdmin(): Promise<void> {
  const res = await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
  });
  await parseJson<{ authenticated: boolean }>(res);
}

export async function fetchAdminRequests(): Promise<{
  requests: SupportRequest[];
  counts: RequestCounts;
}> {
  const res = await fetch('/api/admin/requests', {
    method: 'GET',
    credentials: 'include',
  });
  return parseJson<{ requests: SupportRequest[]; counts: RequestCounts }>(res);
}

export async function updateAdminRequest(
  code: string,
  payload: {
    status?: RequestStatus;
    moderatorReply?: string | null;
    rejectionReason?: string | null;
  }
): Promise<SupportRequest> {
  const res = await fetch(`/api/admin/requests/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ request: SupportRequest }>(res);
  return data.request;
}
