import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import nonceHandler from '../api/auth/nonce.js';
import verifyHandler from '../api/auth/verify.js';
import auditVerifyHandler from '../api/audit/verify.js';
import indexHandler from '../api/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const adminRoot = path.resolve(__dirname, '..');

test('vercel.json rewrites non-API paths to /index.html and routes /api/* to serverless functions', () => {
  const raw = fs.readFileSync(path.join(adminRoot, 'vercel.json'), 'utf8');
  const cfg = JSON.parse(raw) as {
    framework?: string;
    buildCommand?: string;
    outputDirectory?: string;
    rewrites?: Array<{ source: string; destination: string }>;
  };

  assert.equal(cfg.framework, 'vite');
  assert.equal(cfg.buildCommand, 'npm run build');
  assert.equal(cfg.outputDirectory, 'dist');
  assert.ok(Array.isArray(cfg.rewrites) && cfg.rewrites.length >= 2);

  const spaRewrite = cfg.rewrites.find((r) => r.destination === '/index.html');
  assert.ok(spaRewrite, 'Expected SPA fallback rewrite');
  assert.equal(spaRewrite.source, '/((?!api/).*)');

  const apiRewrite = cfg.rewrites.find((r) => r.source === '/api/(.*)');
  assert.ok(apiRewrite, 'Expected /api/(.*) rewrite');
  assert.match(apiRewrite.destination, /^\/api\/index/);
});

test('Vercel API handlers return JSON (never HTML 404) when invoked directly', async () => {
  const prevDbUrl = process.env.NEON_DATABASE_URL;
  delete process.env.NEON_DATABASE_URL;

  try {
    const cases = [
      { label: 'nonce', handler: nonceHandler, method: 'POST', url: '/api/auth/nonce' },
      { label: 'verify', handler: verifyHandler, method: 'POST', url: '/api/auth/verify' },
      { label: 'audit/verify', handler: auditVerifyHandler, method: 'GET', url: '/api/audit/verify' },
      { label: 'index rewrite', handler: indexHandler, method: 'GET', url: '/api/index?__path=/overview' },
    ];

    for (const c of cases) {
      const srv = http.createServer((req, res) => {
        void c.handler(req, res);
      });
      await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
      try {
        const addr = srv.address();
        assert.ok(addr && typeof addr !== 'string');
        const res = await fetch(`http://127.0.0.1:${addr.port}${c.url}`, { method: c.method });
        const ct = res.headers.get('content-type') ?? '';
        const body = (await res.json()) as { error?: string; requestId?: string };
        assert.match(ct, /application\/json/, `${c.label} should return JSON`);
        assert.equal(res.status, 503);
        assert.ok(typeof body.error === 'string' && body.error.length > 0);
        assert.ok(typeof body.requestId === 'string' && body.requestId.length > 0);
      } finally {
        await new Promise<void>((resolve, reject) => srv.close((e) => (e ? reject(e) : resolve())));
      }
    }
  } finally {
    if (prevDbUrl !== undefined) {
      process.env.NEON_DATABASE_URL = prevDbUrl;
    }
  }
});
