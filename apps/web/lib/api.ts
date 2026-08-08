export const API_BASE = '/api';

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST', credentials: 'include',
      });
      return res.ok;
    } catch { return false; }
    finally { refreshing = null; }
  })();
  return refreshing;
}

export async function fetchWithAuth(path: string, options: RequestInit = {}, timeoutMs?: number): Promise<Response> {
  const url = `${API_BASE}${path}`;
  const controller = new AbortController();
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
  const signal = timeoutMs
    ? options.signal
      ? AbortSignal.any([options.signal, controller.signal])
      : controller.signal
    : options.signal;
  const doFetch = () => fetch(url, { ...options, credentials: options.credentials || 'include', signal });

  try {
    let res = await doFetch();
    if (res.status === 401 && !path.startsWith('/auth/')) {
      const refreshed = await tryRefresh();
      if (refreshed) res = await doFetch();
    }
    return res;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 90_000;

export async function api<T = any>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {}, credentials = 'include', timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const isFormData = body instanceof FormData;

  const init: RequestInit = {
    method,
    headers: isFormData ? headers : { 'Content-Type': 'application/json', ...headers },
    credentials,
    body: body ? (isFormData ? body as FormData : JSON.stringify(body)) : undefined,
  };

  let res = await fetchWithAuth(path, init, timeoutMs);

  if (method === 'GET' && (res.status === 502 || res.status === 503 || res.status === 504)) {
    res = await fetchWithAuth(path, init, timeoutMs);
  }

  const data = await res.json();
  if (!res.ok) {
    if (res.status === 502 || res.status === 504) {
      throw new Error('The service is taking too long to respond. Please try again.');
    }
    throw new Error(data.message || `Request failed: ${res.status}`);
  }
  return data;
}
