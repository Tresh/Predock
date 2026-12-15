import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createAdminApp } from '../../src/server/app.js';
import { PgAdminStore } from '../../src/server/store.js';

type ApiRequest = IncomingMessage & {
  body?: unknown;
  _body?: boolean;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => void;
};

let cachedApp: ReturnType<typeof createAdminApp> | null = null;
let cachedDbUrl = '';

function getAdminApp(): ReturnType<typeof createAdminApp> | null {
  const dbUrl = (process.env.NEON_DATABASE_URL ?? '').trim();
  if (!dbUrl) {
    return null;
  }
  if (!cachedApp || cachedDbUrl !== dbUrl) {
    const store = new PgAdminStore(dbUrl);
    cachedApp = createAdminApp({ store });
    cachedDbUrl = dbUrl;
  }
  return cachedApp;
}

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

export default async function handleAdminApi(req: ApiRequest, res: ApiResponse): Promise<void> {
  const requestId = crypto.randomUUID();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  // When Vercel rewrites /api/<subpath> -> /api/index?__path=/<subpath>, restore original /api/<subpath> for Express routing.
  if (req.url) {
    const urlObj = new URL(req.url, 'http://localhost');
    const rewrittenPath = urlObj.searchParams.get('__path');
    if (rewrittenPath !== null) {
      urlObj.searchParams.delete('__path');
      const qs = urlObj.searchParams.toString();
      const normalizedSubpath = rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`;
      req.url = `/api${normalizedSubpath}${qs ? `?${qs}` : ''}`;
    }
  }

  const app = getAdminApp();
  if (!app) {
    res.setHeader('X-Request-Id', requestId);
    sendJson(res, 503, {
      error: 'Database unavailable: NEON_DATABASE_URL is not configured',
      requestId,
    });
    return;
  }

  // Vercel pre-parses req.body and drains the request stream; mark _body so express.json() skips re-reading it.
  try {
    const descriptor = Object.getOwnPropertyDescriptor(req, 'body');
    if (descriptor || 'body' in req) {
      const parsed = req.body;
      if (parsed !== undefined) {
        if (Buffer.isBuffer(parsed)) {
          const raw = parsed.toString('utf8').trim();
          req.body = raw ? JSON.parse(raw) : {};
        } else if (typeof parsed === 'string') {
          req.body = parsed.trim() ? JSON.parse(parsed) : {};
        }
        req._body = true;
      }
    }
  } catch {
    res.setHeader('X-Request-Id', requestId);
    sendJson(res, 400, {
      error: 'Invalid JSON body',
      requestId,
    });
    return;
  }

  await new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
  });
}
