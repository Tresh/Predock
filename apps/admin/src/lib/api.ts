export class AdminApiError extends Error {
  status: number;
  requestId: string;

  constructor(message: string, status: number, requestId = 'unknown') {
    super(message);
    this.status = status;
    this.requestId = requestId;
  }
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
    let errMsg = `Request failed (${res.status})`;
    let requestId = res.headers.get('X-Request-Id') ?? 'unknown';
    try {
      const data = (await res.json()) as { error?: string; requestId?: string };
      if (data.error) errMsg = data.error;
      if (data.requestId) requestId = data.requestId;
    } catch {
      // Ignore parse failure
    }
    throw new AdminApiError(errMsg, res.status, requestId);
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
  const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts?.[0]) {
    throw new Error('No wallet account selected.');
  }
  return accounts[0].toLowerCase();
}

export async function signMessageWithWallet(address: string, message: string): Promise<string> {
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  if (!eth) {
    throw new Error('No browser wallet found.');
  }
  const sig = (await eth.request({
    method: 'personal_sign',
    params: [message, address],
  })) as string;
  return sig;
}
