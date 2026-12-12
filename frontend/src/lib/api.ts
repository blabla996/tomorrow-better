/** Small fetch wrapper for the backend API (/api/v1). */

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly scope?: string;

  constructor(status: number, detail: string, scope?: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.scope = scope;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }

  get isConsentRequired(): boolean {
    return this.status === 403 && this.detail === 'consent_required';
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function api<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network_error');
  }
  if (!response.ok) {
    let data: { detail?: unknown; scope?: string } = {};
    try {
      data = await response.json();
    } catch {
      // body was not JSON
    }
    const detail = typeof data.detail === 'string' ? data.detail : 'error';
    throw new ApiError(response.status, detail, data.scope);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const CACHE_PREFIX = 'mejorate.cache.';

/**
 * GET that remembers the last good answer in localStorage, so the app can still
 * show something (and register a check-in) without connection.
 */
export async function apiCached<T>(path: string): Promise<T> {
  try {
    const data = await api<T>(path);
    try {
      localStorage.setItem(CACHE_PREFIX + path, JSON.stringify(data));
    } catch {
      // storage full or blocked: ignore
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.isNetwork) {
      try {
        const cached = localStorage.getItem(CACHE_PREFIX + path);
        if (cached) return JSON.parse(cached) as T;
      } catch {
        // ignore
      }
    }
    throw error;
  }
}

export function clearApiCache(): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(CACHE_PREFIX))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore
  }
}
