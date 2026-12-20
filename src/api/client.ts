const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

// Keep auth token exclusively in JS memory (never localStorage/sessionStorage).
let memoryToken: string | null = null;
let warmupSent = false;

export function warmupApi(): void {
  if (warmupSent) return;
  warmupSent = true;
  fetch(`${API_BASE}/health`, { method: 'GET' }).catch(() => {
    warmupSent = false;
  });
}

function isRetryableRequest(path: string, method: string): boolean {
  const upper = method.toUpperCase();
  if (upper === 'GET' || upper === 'HEAD') return true;
  return path.startsWith('/auth/login') || path.startsWith('/auth/register') || path.startsWith('/auth/forgot-password');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const maxRetries = 2;
  let response: Response | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...options,
        cache: 'no-store',
        credentials: 'same-origin',
        headers,
      });

      // 503 is returned before hitting the DB handler on cold start, so retrying is safe.
      if (response.status === 503 && attempt < maxRetries) {
        await sleep(600 * (attempt + 1));
        continue;
      }

      if (
        (response.status === 502 || response.status === 504) &&
        isRetryableRequest(path, method) &&
        attempt < maxRetries
      ) {
        await sleep(600 * (attempt + 1));
        continue;
      }

      break;
    } catch {
      if (isRetryableRequest(path, method) && attempt < maxRetries) {
        await sleep(600 * (attempt + 1));
        continue;
      }
      throw new ApiError('Network error. Please check your connection and try again.', 0);
    }
  }

  if (!response) {
    throw new ApiError('Network error. Please check your connection and try again.', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed (${response.status}).`,
      response.status
    );
  }

  return data as T;
}

export async function downloadReportFile(path: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  const response = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers,
  });
  if (!response.ok) {
    let msg = 'Could not export Excel report.';
    try {
      const errData = await response.json();
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore parse errors
    }
    throw new ApiError(msg, response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const downloadCsvReport = downloadReportFile;
