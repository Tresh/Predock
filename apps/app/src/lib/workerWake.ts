export const DEFAULT_WORKER_URL = 'https://web3-stocks-prediction-worker.onrender.com';
export const WAKE_COOLDOWN_MS = 60_000;
export const WAKE_TIMEOUT_MS = 150_000;
export const WAKE_REQUEST_TIMEOUT_MS = 15_000;
export const DEFAULT_RETRY_AFTER_MS = 60_000;
export const MAX_RETRY_AFTER_MS = 10 * 60_000;

export const WAKE_ERROR_MESSAGE = "Can't reach the market right now";
export const WAKE_TIMEOUT_MESSAGE = 'Market is starting, try again in a moment';

export interface WakeAssetStatus {
  assetId: number;
  awake: boolean;
  notAwakeYet: boolean;
  paused: boolean;
  failed: boolean;
  inFlight: boolean;
  wakeSucceededAtMs: number | null;
  rateLimitedUntilMs: number | null;
  lastAttemptAtMs: number | null;
  message: string | null;
}

export interface WakeClientOptions {
  workerUrl?: string;
  fetchFn?: typeof fetch;
  nowFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  onStatusChange?: (status: WakeAssetStatus) => void;
}

export function resolveWorkerBaseUrl(overrideUrl?: string): string {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_WORKER_URL as string | undefined)
      : undefined;
  const raw = (overrideUrl ?? envUrl ?? DEFAULT_WORKER_URL).trim();
  const base = raw || DEFAULT_WORKER_URL;
  return base.replace(/\/+$/, '');
}

export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number {
  if (!headerValue) return DEFAULT_RETRY_AFTER_MS;
  const trimmed = headerValue.trim();
  if (!trimmed) return DEFAULT_RETRY_AFTER_MS;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, Math.round(seconds * 1000)));
    }
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const delta = parsedDate - nowMs;
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, delta));
  }

  return DEFAULT_RETRY_AFTER_MS;
}

export function isNotAwakeResponse(payload: unknown, assetId: number): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const obj = payload as Record<string, unknown>;

  if (obj.awake === false || obj.isAwake === false || obj.active === false) {
    return true;
  }

  const statusVal =
    typeof obj.status === 'string' ? obj.status.trim().toLowerCase() : '';
  if (
    statusVal === 'idle' ||
    statusVal === 'sleeping' ||
    statusVal === 'waking' ||
    statusVal === 'queued' ||
    statusVal === 'pending' ||
    statusVal === 'scheduled' ||
    statusVal === 'waiting' ||
    statusVal === 'not_awake'
  ) {
    return true;
  }

  if (Array.isArray(obj.activeAssets)) {
    const activeIds = obj.activeAssets
      .map((item) => Number(item))
      .filter((n) => Number.isFinite(n));
    if (!activeIds.includes(assetId)) {
      return true;
    }
  }

  const msg = typeof obj.message === 'string' ? obj.message : '';
  if (/not awake|next shared start|waking/i.test(msg)) {
    return true;
  }

  return false;
}

export function isWakeWaitingTimedOut(
  status: Pick<WakeAssetStatus, 'failed' | 'wakeSucceededAtMs'> | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!status || status.failed || status.wakeSucceededAtMs === null) {
    return false;
  }
  return nowMs - status.wakeSucceededAtMs >= WAKE_TIMEOUT_MS;
}

function defaultSleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class WorkerWakeClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly nowFn: () => number;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly onStatusChange?: (status: WakeAssetStatus) => void;

  private lastVisitAttemptByAsset = new Map<number, number>();
  private statusByAsset = new Map<number, WakeAssetStatus>();
  private inFlightByAsset = new Map<number, Promise<WakeAssetStatus>>();
  private rateLimitedUntilMs = 0;

  constructor(options: WakeClientOptions = {}) {
    this.baseUrl = resolveWorkerBaseUrl(options.workerUrl);
    this.fetchFn =
      options.fetchFn ??
      ((input, init) => globalThis.fetch(input, init));
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.sleepFn = options.sleepFn ?? defaultSleep;
    this.onStatusChange = options.onStatusChange;
  }

  getStatus(assetId: number): WakeAssetStatus {
    return (
      this.statusByAsset.get(assetId) ?? {
        assetId,
        awake: true,
        notAwakeYet: false,
        paused: false,
        failed: false,
        inFlight: false,
        wakeSucceededAtMs: null,
        rateLimitedUntilMs: null,
        lastAttemptAtMs: null,
        message: null,
      }
    );
  }

  private setStatus(status: WakeAssetStatus): WakeAssetStatus {
    this.statusByAsset.set(status.assetId, status);
    this.onStatusChange?.(status);
    return status;
  }

  clearNotAwakeFlag(assetId: number): void {
    const existing = this.statusByAsset.get(assetId);
    if (!existing) return;
    if (!existing.notAwakeYet && !existing.failed && existing.wakeSucceededAtMs === null) {
      return;
    }
    this.setStatus({
      ...existing,
      awake: true,
      notAwakeYet: false,
      failed: false,
      wakeSucceededAtMs: null,
      message: existing.failed ? null : existing.message,
    });
  }

  async wakeOnVisit(assetId: number): Promise<WakeAssetStatus> {
    return this.wake(assetId, { bypassVisitThrottle: false, resetTimer: false });
  }

  async wakeAfterBet(assetId: number): Promise<WakeAssetStatus> {
    return this.wake(assetId, { bypassVisitThrottle: true, resetTimer: false });
  }

  async retry(assetId: number): Promise<WakeAssetStatus> {
    this.rateLimitedUntilMs = 0;
    this.lastVisitAttemptByAsset.delete(assetId);
    return this.wake(assetId, {
      bypassVisitThrottle: true,
      resetTimer: true,
      ignoreRateLimit: true,
    });
  }

  private async wake(
    assetId: number,
    options: {
      bypassVisitThrottle: boolean;
      resetTimer: boolean;
      ignoreRateLimit?: boolean;
    },
  ): Promise<WakeAssetStatus> {
    if (!Number.isInteger(assetId) || assetId <= 0) {
      return this.getStatus(assetId);
    }

    const nowMs = this.nowFn();
    if (!options.ignoreRateLimit && nowMs < this.rateLimitedUntilMs) {
      return this.getStatus(assetId);
    }

    const existingFlight = this.inFlightByAsset.get(assetId);
    if (existingFlight && !options.bypassVisitThrottle) {
      return existingFlight;
    }

    if (!options.bypassVisitThrottle) {
      const lastAttempt = this.lastVisitAttemptByAsset.get(assetId);
      if (lastAttempt !== undefined && nowMs - lastAttempt < WAKE_COOLDOWN_MS) {
        return this.getStatus(assetId);
      }
    }

    this.lastVisitAttemptByAsset.set(assetId, nowMs);
    const prevStatus = this.getStatus(assetId);
    this.setStatus({
      ...prevStatus,
      failed: false,
      inFlight: true,
      wakeSucceededAtMs: options.resetTimer ? null : prevStatus.wakeSucceededAtMs,
      message: options.resetTimer ? null : prevStatus.message,
    });

    const requestPromise = (async (): Promise<WakeAssetStatus> => {
      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      const abortTimer = controller
        ? setTimeout(() => controller.abort(), WAKE_REQUEST_TIMEOUT_MS)
        : null;

      try {
        const res = await this.fetchFn(`${this.baseUrl}/wake/${assetId}`, {
          method: 'POST',
          ...(controller ? { signal: controller.signal } : {}),
        });

        if (res.status === 429) {
          const retryMs = parseRetryAfterMs(
            res.headers.get('Retry-After'),
            this.nowFn(),
          );
          const until = this.nowFn() + retryMs;
          this.rateLimitedUntilMs = Math.max(this.rateLimitedUntilMs, until);
          const pausedStatus = this.setStatus({
            assetId,
            awake: false,
            notAwakeYet: true,
            paused: true,
            failed: true,
            inFlight: false,
            wakeSucceededAtMs: null,
            rateLimitedUntilMs: this.rateLimitedUntilMs,
            lastAttemptAtMs: nowMs,
            message: WAKE_ERROR_MESSAGE,
          });
          await this.sleepFn(retryMs);
          return pausedStatus;
        }

        let payload: unknown = null;
        try {
          const text = await res.text();
          payload = text ? (JSON.parse(text) as unknown) : null;
        } catch {
          payload = null;
        }

        if (!res.ok) {
          return this.setStatus({
            assetId,
            awake: false,
            notAwakeYet: false,
            paused: false,
            failed: true,
            inFlight: false,
            wakeSucceededAtMs: null,
            rateLimitedUntilMs: null,
            lastAttemptAtMs: nowMs,
            message: WAKE_ERROR_MESSAGE,
          });
        }

        const obj =
          payload && typeof payload === 'object'
            ? (payload as Record<string, unknown>)
            : null;
        const notAwakeYet = isNotAwakeResponse(payload, assetId);
        const paused = Boolean(obj?.paused === true);
        const msg = typeof obj?.message === 'string' ? obj.message : null;
        const current = this.getStatus(assetId);
        const wakeSucceededAtMs =
          options.resetTimer || current.wakeSucceededAtMs === null
            ? nowMs
            : current.wakeSucceededAtMs;

        return this.setStatus({
          assetId,
          awake: !notAwakeYet,
          notAwakeYet,
          paused,
          failed: false,
          inFlight: false,
          wakeSucceededAtMs,
          rateLimitedUntilMs: null,
          lastAttemptAtMs: nowMs,
          message: msg,
        });
      } catch {
        return this.setStatus({
          assetId,
          awake: false,
          notAwakeYet: false,
          paused: false,
          failed: true,
          inFlight: false,
          wakeSucceededAtMs: null,
          rateLimitedUntilMs: null,
          lastAttemptAtMs: nowMs,
          message: WAKE_ERROR_MESSAGE,
        });
      } finally {
        if (abortTimer !== null) {
          clearTimeout(abortTimer);
        }
        this.inFlightByAsset.delete(assetId);
      }
    })();

    this.inFlightByAsset.set(assetId, requestPromise);
    return requestPromise;
  }
}
