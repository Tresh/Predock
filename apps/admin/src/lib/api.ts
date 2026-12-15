export class AdminApiError extends Error {
  status: number;
  path: string;
  requestId?: string;
  rawBody?: unknown;

  constructor(
    message: string,
    status: number,
    options: { path?: string; requestId?: string; rawBody?: unknown } = {},
  ) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.path = options.path ?? '';
    const cleanId = options.requestId?.trim();
    this.requestId = cleanId && cleanId.toLowerCase() !== 'unknown' ? cleanId : undefined;
    this.rawBody = options.rawBody;
  }
}

export interface UiError {
  message: string;
  requestId?: string;
}

export interface SignInError extends UiError {
  isLockout: boolean;
}

export function extractErrorMessage(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed && trimmed !== '[object Object]') {
      return trimmed;
    }
    return fallback;
  }

  if (raw instanceof Error) {
    const trimmed = raw.message.trim();
    if (trimmed && trimmed !== '[object Object]') {
      return trimmed;
    }
    if (raw instanceof AdminApiError && raw.rawBody !== undefined) {
      return extractErrorMessage(raw.rawBody, fallback);
    }
    return fallback;
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const key of ['message', 'error', 'detail', 'reason'] as const) {
      if (obj[key] !== undefined && obj[key] !== null) {
        const extracted = extractErrorMessage(obj[key], '');
        if (extracted) return extracted;
      }
    }
  }

  return fallback;
}

export function formatSignInError(err: unknown): SignInError {
  console.error('[admin-signin] failed', err);

  if (err instanceof AdminApiError) {
    if (err.status >= 500) {
      console.error('[admin-signin] server error', {
        status: err.status,
        path: err.path,
        requestId: err.requestId,
        body: err.rawBody,
      });
      return {
        message: 'Sign-in is unavailable right now. Check the server configuration.',
        requestId: err.requestId,
        isLockout: false,
      };
    }

    const message = extractErrorMessage(err.message, 'Sign-in failed. Try again.');
    const isLockout = err.status === 429 || /locked|too many failed/i.test(message);
    return {
      message,
      requestId: err.requestId,
      isLockout,
    };
  }

  return {
    message: extractErrorMessage(err, 'Sign-in failed. Try again.'),
    isLockout: false,
  };
}

export function formatUiError(err: unknown, fallback = 'Request failed. Try again.'): UiError {
  console.error('[admin-ui] request error', err);
  if (err instanceof AdminApiError) {
    return {
      message: extractErrorMessage(err.message, fallback),
      requestId: err.requestId,
    };
  }
  return {
    message: extractErrorMessage(err, fallback),
  };
}

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (method !== 'GET') {
    headers['Idempotency-Key'] = options.idempotencyKey ?? crypto.randomUUID();
  }

  const res = await fetch(path, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const headerId = res.headers.get('X-Request-Id')?.trim();
    let requestId = headerId && headerId.toLowerCase() !== 'unknown' ? headerId : undefined;
    let parsedBody: unknown = undefined;
    let errMsg = `Request failed (${res.status})`;

    const rawText = await res.text().catch(() => '');
    if (rawText) {
      try {
        parsedBody = JSON.parse(rawText) as unknown;
        if (parsedBody && typeof parsedBody === 'object') {
          const obj = parsedBody as Record<string, unknown>;
          if (typeof obj.requestId === 'string') {
            const bodyId = obj.requestId.trim();
            if (bodyId && bodyId.toLowerCase() !== 'unknown') {
              requestId = bodyId;
            }
          }
          errMsg = extractErrorMessage(parsedBody, errMsg);
        }
      } catch {
        parsedBody = rawText;
      }
    }

    console.error('[admin-api] response error', {
      status: res.status,
      path,
      requestId,
      body: parsedBody,
    });

    throw new AdminApiError(errMsg, res.status, { path, requestId, rawBody: parsedBody });
  }

  return (await res.json()) as T;
}

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

export async function connectInjectedWallet(): Promise<string> {
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  if (!eth) {
    throw new Error('No browser wallet found. Install MetaMask or Coinbase Wallet.');
  }
  try {
    const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
    if (!accounts?.[0]) {
      throw new Error('No wallet account selected.');
    }
    return accounts[0].toLowerCase();
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Unable to connect wallet.'));
  }
}

export async function signMessageWithWallet(address: string, message: string): Promise<string> {
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  if (!eth) {
    throw new Error('No browser wallet found.');
  }
  try {
    const sig = (await eth.request({
      method: 'personal_sign',
      params: [message, address],
    })) as string;
    return sig;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Wallet signature was cancelled or failed.'));
  }
}
