import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createBaseChainVerifier,
  createInMemoryActivityDb,
  createNeonActivityDb,
  handleActivityGetFeed,
  handleActivityGetWallet,
  handleActivityPost,
  resolveNeonDatabaseUrl,
  type ActivityDbClient,
} from './_lib/activityService.js';

let fallbackActivityDb: ActivityDbClient | null = null;

function getActivityDb(): ActivityDbClient {
  const neonUrl = resolveNeonDatabaseUrl();
  if (neonUrl) {
    return createNeonActivityDb(neonUrl);
  }
  if (!fallbackActivityDb) {
    console.warn('[api/activity] Neon DB URL not set — using in-memory activity store');
    fallbackActivityDb = createInMemoryActivityDb();
  }
  return fallbackActivityDb;
}

type ApiRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => void;
};

function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const nextRes = res.status(statusCode);
    if (typeof nextRes?.json === 'function') {
      nextRes.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: ApiRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
    return req.body;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const MAX_BODY_BYTES = 16 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('BODY_TOO_LARGE');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getQueryParam(req: ApiRequest, key: string): string | null {
  if (req.query && key in req.query) {
    const val = req.query[key];
    return Array.isArray(val) ? (val[0] ?? null) : (val ?? null);
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  return url.searchParams.get(key);
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  try {
    const db = getActivityDb();

    if (req.method === 'POST') {
      let body: unknown;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const msg =
          err instanceof Error && err.message === 'BODY_TOO_LARGE'
            ? 'Request body too large'
            : 'Invalid JSON body';
        sendJson(res, 400, { error: msg });
        return;
      }

      const verifier = createBaseChainVerifier(
        process.env.BASE_MAINNET_RPC_URL?.trim() ||
          process.env.VITE_BASE_MAINNET_RPC_URL?.trim() ||
          undefined,
      );
      const result = await handleActivityPost(body, { db, verifier });
      sendJson(res, result.status, result.body);
      return;
    }

    if (req.method === 'GET') {
      const wallet = getQueryParam(req, 'wallet');
      const limit = getQueryParam(req, 'limit');

      if (wallet !== null) {
        const before = getQueryParam(req, 'before');
        const result = await handleActivityGetWallet({ wallet, limit, before }, { db });
        sendJson(res, result.status, result.body);
        return;
      }

      const since = getQueryParam(req, 'since');
      const result = await handleActivityGetFeed({ since, limit }, { db });
      sendJson(res, result.status, result.body);
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('[api/activity] Request failed:', err instanceof Error ? err.message : 'error');
    sendJson(res, 500, { error: 'Server configuration or database error' });
  }
}
