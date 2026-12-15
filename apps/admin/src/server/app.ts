import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { computeLineDiff, formatAuditCsv, verifyAuditChain } from './audit.js';
import {
  ADMIN_CHAIN_ID,
  NONCE_TTL_MS,
  buildSiweMessage,
  defaultSignatureVerifier,
  generateNonce,
  generateOpaqueToken,
  hashToken,
  isResignFresh,
  isSessionExpired,
  type SignatureVerifier,
} from './auth.js';
import {
  buildMarketSafeCalls,
  createBaseChainReader,
  type ChainReader,
} from './chain.js';
import type { AdminStore } from './store.js';
import type { AdminRole, AdminSession } from './types.js';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      adminSession?: AdminSession;
      idempotencyKey?: string;
    }
  }
}

const addressSchema = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid EVM address');

const roleRank: Record<AdminRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
};

function sendError(res: Response, req: Request, status: number, message: string): void {
  res.status(status).json({
    error: message,
    requestId: req.requestId ?? 'unknown',
  });
}

function getRequestDomain(req: Request): string {
  const fwd = req.headers['x-forwarded-host'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd ?? req.headers.host ?? 'admin.predock.xyz';
  return raw.split(',')[0].trim() || 'admin.predock.xyz';
}

function isDeadEmptyAdminRound(r: { totalPoolUsdc: string; phase: number }): boolean {
  return Number(r.totalPoolUsdc) === 0 && r.phase !== 0;
}

function mapStoreError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : 'Unexpected server error';
  if (msg.startsWith('NOT_FOUND:')) return { status: 404, message: msg.slice(10) };
  if (msg.startsWith('FORBIDDEN:')) return { status: 403, message: msg.slice(10) };
  if (msg.startsWith('CONFLICT:')) return { status: 409, message: msg.slice(9) };
  return { status: 500, message: 'Internal server error' };
}

export interface AdminAppDeps {
  store: AdminStore;
  chainReader?: ChainReader;
  signatureVerifier?: SignatureVerifier;
  nowFn?: () => number;
}

export function createAdminApp(deps: AdminAppDeps) {
  const app = express();
  const store = deps.store;
  const chainReader = deps.chainReader ?? createBaseChainReader();
  const signatureVerifier = deps.signatureVerifier ?? defaultSignatureVerifier;
  const nowFn = deps.nowFn ?? (() => Date.now());

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.use('/api', (req, res, next) => {
    const requestId = crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    void store
      .ensureInitialized()
      .then(() => next())
      .catch(() => sendError(res, req, 503, 'Database unavailable'));
  });

  // Public read-only risk policy endpoint (no auth required)
  app.get('/api/public/risk-policy', async (req, res) => {
    try {
      const pub = await store.getPublishedRiskPolicy();
      if (!pub) {
        sendError(res, req, 404, 'No published risk policy');
        return;
      }
      res.json({
        versionNum: pub.versionNum,
        markdown: pub.markdown,
        publishedAt: pub.publishedAt,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  // Auth: Request SIWE nonce
  app.post('/api/auth/nonce', async (req, res) => {
    const schema = z.object({
      address: addressSchema,
      purpose: z.enum(['signin', 'resign']).optional().default('signin'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, req, 400, parsed.error.issues[0]?.message ?? 'Invalid request');
      return;
    }

    const address = parsed.data.address.toLowerCase();
    const nowMs = nowFn();
    const rate = await store.getRateLimit(address);
    if (rate?.lockedUntil && nowMs < Date.parse(rate.lockedUntil)) {
      sendError(res, req, 429, 'Account temporarily locked after failed sign-in attempts');
      return;
    }

    // Bootstrap first admin ONLY when admin_accounts is completely empty and INITIAL_ADMIN_ADDRESS matches
    const totalAdmins = await store.countAdmins();
    const bootstrapAddr = (process.env.INITIAL_ADMIN_ADDRESS ?? '').trim().toLowerCase();
    if (totalAdmins === 0 && bootstrapAddr && bootstrapAddr === address) {
      await store.seedInitialAdmin(address, 'Initial Admin');
    }

    const admin = await store.getAdminByAddress(address);
    if (!admin) {
      await store.recordFailedAttempt(address, nowMs);
      sendError(res, req, 403, 'Wallet address is not in the admin table');
      return;
    }

    const nonce = generateNonce();
    const domain = getRequestDomain(req);
    const issuedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + NONCE_TTL_MS).toISOString();

    await store.createNonce({ nonce, address, domain, expiresAt, usedAt: null });

    const message = buildSiweMessage({
      domain,
      address,
      nonce,
      issuedAt,
      expiresAt,
      purpose: parsed.data.purpose,
    });

    res.json({
      nonce,
      domain,
      chainId: ADMIN_CHAIN_ID,
      issuedAt,
      expiresAt,
      message,
    });
  });

  // Auth: Verify SIWE signature -> issue bearer session
  app.post('/api/auth/verify', async (req, res) => {
    const schema = z.object({
      address: addressSchema,
      nonce: z.string().min(8).max(128),
      issuedAt: z.string().min(10),
      expiresAt: z.string().min(10),
      signature: z.string().regex(/^0x[a-fA-F0-9]+$/, 'Invalid signature'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, req, 400, parsed.error.issues[0]?.message ?? 'Invalid sign-in payload');
      return;
    }

    const address = parsed.data.address.toLowerCase();
    const nowMs = nowFn();
    const rate = await store.getRateLimit(address);
    if (rate?.lockedUntil && nowMs < Date.parse(rate.lockedUntil)) {
      sendError(res, req, 429, 'Too many failed attempts. Locked for 15 minutes.');
      return;
    }

    const admin = await store.getAdminByAddress(address);
    if (!admin) {
      await store.recordFailedAttempt(address, nowMs);
      sendError(res, req, 403, 'Wallet address is not an authorized admin');
      return;
    }

    const domain = getRequestDomain(req);
    const consumed = await store.consumeNonce(
      parsed.data.nonce,
      address,
      domain,
      new Date(nowMs).toISOString(),
    );
    if (!consumed) {
      const nextRate = await store.recordFailedAttempt(address, nowMs);
      await store.appendAudit({
        who: address,
        role: admin.role,
        action: 'auth.signin_failed',
        target: address,
        newValue: { reason: 'invalid_or_expired_nonce', failedCount: nextRate.failedCount },
        result: 'rejected',
      });
      sendError(
        res,
        req,
        nextRate.lockedUntil ? 429 : 401,
        nextRate.lockedUntil
          ? 'Too many failed attempts. Locked for 15 minutes.'
          : 'Invalid or expired sign-in nonce',
      );
      return;
    }

    const expectedMessage = buildSiweMessage({
      domain,
      address,
      nonce: parsed.data.nonce,
      issuedAt: parsed.data.issuedAt,
      expiresAt: parsed.data.expiresAt,
      purpose: 'signin',
    });

    const sigOk = await signatureVerifier.verify({
      address: address as `0x${string}`,
      message: expectedMessage,
      signature: parsed.data.signature as `0x${string}`,
    });

    if (!sigOk) {
      const nextRate = await store.recordFailedAttempt(address, nowMs);
      await store.appendAudit({
        who: address,
        role: admin.role,
        action: 'auth.signin_failed',
        target: address,
        newValue: { reason: 'bad_signature', failedCount: nextRate.failedCount },
        result: 'rejected',
      });
      sendError(
        res,
        req,
        nextRate.lockedUntil ? 429 : 401,
        nextRate.lockedUntil
          ? 'Too many failed attempts. Locked for 15 minutes.'
          : 'Signature verification failed',
      );
      return;
    }

    await store.clearRateLimit(address);
    await store.touchAdminSignIn(address);

    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const session = await store.createSession({
      tokenHash,
      address,
      role: admin.role,
      nowMs,
    });

    await store.appendAudit({
      who: address,
      role: admin.role,
      action: 'auth.signin',
      target: address,
      newValue: { chainId: ADMIN_CHAIN_ID },
      result: 'ok',
    });

    res.json({
      token: rawToken,
      account: admin,
      session: {
        address: session.address,
        role: session.role,
        expiresAt: session.expiresAt,
        lastResignedAt: session.lastResignedAt,
      },
    });
  });

  // Session authentication middleware for all remaining /api/* routes
  const requireSession = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization ?? '';
    const match = /^Bearer\s+([a-fA-F0-9]{32,128})$/.exec(authHeader.trim());
    if (!match) {
      sendError(res, req, 401, 'Sign in required');
      return;
    }

    const tokenHash = hashToken(match[1]);
    const session = await store.getSession(tokenHash);
    const nowMs = nowFn();
    if (!session || isSessionExpired(session, nowMs)) {
      sendError(res, req, 401, 'Session expired. Please sign in again.');
      return;
    }

    const account = await store.getAdminByAddress(session.address);
    if (!account) {
      await store.revokeSession(tokenHash);
      sendError(res, req, 403, 'Admin account deactivated');
      return;
    }

    session.role = account.role;
    await store.touchSession(tokenHash, new Date(nowMs).toISOString());
    req.adminSession = session;
    next();
  };

  const requireRole =
    (minRole: AdminRole) => (req: Request, res: Response, next: NextFunction) => {
      const session = req.adminSession;
      if (!session) {
        sendError(res, req, 401, 'Sign in required');
        return;
      }
      if (roleRank[session.role] < roleRank[minRole]) {
        sendError(res, req, 403, `Requires ${minRole} role`);
        return;
      }
      next();
    };

  const requireRecentResign = (req: Request, res: Response, next: NextFunction) => {
    const session = req.adminSession;
    if (!session || !isResignFresh(session.lastResignedAt, nowFn())) {
      sendError(res, req, 403, 'Fresh wallet re-signature required to apply risk changes');
      return;
    }
    next();
  };

  const withIdempotency =
    (handler: (req: Request, res: Response) => Promise<{ status: number; body: unknown }>) =>
    async (req: Request, res: Response) => {
      const session = req.adminSession!;
      const rawKey = req.headers['idempotency-key'];
      const key = (Array.isArray(rawKey) ? rawKey[0] : rawKey ?? '').trim();
      if (!key || key.length < 8 || key.length > 128) {
        sendError(res, req, 400, 'Idempotency-Key header is required');
        return;
      }

      const routeKey = req.baseUrl + req.path;
      const existing = await store.getIdempotentResponse(key, session.address, req.method, routeKey);
      if (existing) {
        res.status(existing.statusCode).json(existing.responseBody);
        return;
      }

      try {
        const result = await handler(req, res);
        await store.saveIdempotentResponse(
          key,
          session.address,
          req.method,
          routeKey,
          result.status,
          result.body,
        );
        res.status(result.status).json(result.body);
      } catch (err) {
        const mapped = mapStoreError(err);
        sendError(res, req, mapped.status, mapped.message);
      }
    };

  app.get('/api/auth/session', requireSession, async (req, res) => {
    const s = req.adminSession!;
    const account = await store.getAdminByAddress(s.address);
    res.json({
      authenticated: true,
      account,
      session: {
        address: s.address,
        role: s.role,
        expiresAt: s.expiresAt,
        lastResignedAt: s.lastResignedAt,
        resignFresh: isResignFresh(s.lastResignedAt, nowFn()),
      },
    });
  });

  app.post('/api/auth/resign', requireSession, async (req, res) => {
    const schema = z.object({
      nonce: z.string().min(8).max(128),
      issuedAt: z.string().min(10),
      expiresAt: z.string().min(10),
      signature: z.string().regex(/^0x[a-fA-F0-9]+$/),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, req, 400, 'Invalid re-signature payload');
      return;
    }

    const s = req.adminSession!;
    const nowMs = nowFn();
    const domain = getRequestDomain(req);
    const consumed = await store.consumeNonce(
      parsed.data.nonce,
      s.address,
      domain,
      new Date(nowMs).toISOString(),
    );
    if (!consumed) {
      sendError(res, req, 401, 'Invalid or expired re-sign nonce');
      return;
    }

    const msg = buildSiweMessage({
      domain,
      address: s.address,
      nonce: parsed.data.nonce,
      issuedAt: parsed.data.issuedAt,
      expiresAt: parsed.data.expiresAt,
      purpose: 'resign',
    });

    const ok = await signatureVerifier.verify({
      address: s.address as `0x${string}`,
      message: msg,
      signature: parsed.data.signature as `0x${string}`,
    });
    if (!ok) {
      sendError(res, req, 401, 'Re-signature verification failed');
      return;
    }

    const nowIso = new Date(nowMs).toISOString();
    await store.updateSessionResign(s.tokenHash, nowIso);
    await store.appendAudit({
      who: s.address,
      role: s.role,
      action: 'auth.resign',
      target: s.address,
      result: 'ok',
    });

    res.json({ ok: true, lastResignedAt: nowIso });
  });

  app.post('/api/auth/logout', requireSession, async (req, res) => {
    const s = req.adminSession!;
    await store.revokeSession(s.tokenHash);
    await store.appendAudit({
      who: s.address,
      role: s.role,
      action: 'auth.logout',
      target: s.address,
      result: 'ok',
    });
    res.json({ ok: true });
  });

  // 1. Overview
  app.get('/api/overview', requireSession, async (req, res) => {
    try {
      const [snapshot, workerStatus, todayActivity] = await Promise.all([
        chainReader.getSnapshot(80),
        store.getWorkerStatus(),
        store.getActivityTodayTotals(),
      ]);

      const visibleRounds = snapshot.rounds.filter((r) => !isDeadEmptyAdminRound(r));
      const startOfDaySec = Math.floor(
        Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) /
          1000,
      );
      const todayRounds = visibleRounds.filter((r) => r.lockTime >= startOfDaySec);
      const feesAccruedToday = todayRounds
        .reduce((acc, r) => acc + Number(r.feeUsdc), 0)
        .toFixed(2);

      const assetStatuses = snapshot.assets.map((asset) => {
        const latest = visibleRounds.find((r) => r.assetId === asset.id);
        let status: 'open' | 'locked' | 'settling' | 'paused' = 'paused';
        if (snapshot.paused || asset.enabled === false) {
          status = 'paused';
        } else if (latest) {
          if (latest.phase === 0) status = 'open';
          else if (latest.phase === 1) status = 'locked';
          else if (latest.phase === 2) status = 'settling';
          else status = asset.enabled ? 'open' : 'paused';
        } else if (asset.enabled) {
          status = 'open';
        }
        return {
          assetId: asset.id,
          ticker: asset.ticker,
          status,
          latestRoundId: latest?.id ?? null,
        };
      });

      const problems: string[] = [];
      if (snapshot.paused) {
        problems.push('PredictionMarket contract is currently paused');
      }
      if (snapshot.keeperLowBalance) {
        problems.push(`Keeper ETH balance low (${snapshot.keeperEthBalance ?? '0'} ETH)`);
      }
      if (snapshot.safe.warning) {
        problems.push(snapshot.safe.warning);
      }
      const nowSec = Math.floor(nowFn() / 1000);
      for (const r of visibleRounds) {
        if (Number(r.totalPoolUsdc) > 0 && r.status !== 2 && r.endTime > 0 && nowSec > r.endTime + 120) {
          problems.push(`Round #${r.id} past endTime and not settled`);
          if (problems.length >= 8) break;
        }
      }
      if (workerStatus.lastTickAt) {
        const tickAgeMs = nowFn() - Date.parse(workerStatus.lastTickAt);
        if (Number.isFinite(tickAgeMs) && tickAgeMs > 5 * 60_000) {
          const mins = Math.round(tickAgeMs / 60_000);
          problems.push(`Worker heartbeat stale (last tick ${mins}m ago)`);
        }
      }
      if (snapshot.readError) {
        problems.push(`Chain read notice: ${snapshot.readError}`);
      }

      res.json({
        assetStatuses,
        today: {
          roundsCount: todayRounds.length,
          betsCount: todayActivity.betsToday,
          usdcStaked: todayActivity.volumeTodayUsdc,
          feesAccruedUsdc: feesAccruedToday,
        },
        worker: workerStatus,
        keeperEthBalance: snapshot.keeperEthBalance,
        keeperAddress: snapshot.keeperAddress,
        problems,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  // 2. Markets
  app.get('/api/markets', requireSession, async (req, res) => {
    try {
      const snapshot = await chainReader.getSnapshot(20);
      const globalCalls = buildMarketSafeCalls({
        marketAddress: snapshot.marketAddress,
        safeAddress: snapshot.safe.address,
        roundCapUsdc: snapshot.roundCapUsdc ?? '500',
        feeBps: 300,
      });
      const assetsWithCalls = snapshot.assets.map((a) => ({
        ...a,
        safeCalls: buildMarketSafeCalls({
          marketAddress: snapshot.marketAddress,
          safeAddress: snapshot.safe.address,
          assetId: a.id,
          enabled: !(a.enabled ?? true),
          minStakeUsdc: a.minStakeUsdc ?? '1',
          maxStakeUsdc: a.maxStakeUsdc ?? '1',
        }).setAssetConfigCall,
      }));
      res.json({
        rpcConfigured: snapshot.rpcConfigured,
        marketAddress: snapshot.marketAddress,
        paused: snapshot.paused,
        roundCapUsdc: snapshot.roundCapUsdc,
        safe: snapshot.safe,
        globalCalls,
        assets: assetsWithCalls,
        readError: snapshot.readError,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  // 3. Rounds (paginated & filtered)
  app.get('/api/rounds', requireSession, async (req, res) => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
      const assetFilter = req.query.assetId ? Number(req.query.assetId) : null;
      const durationFilter = req.query.duration ? Number(req.query.duration) : null;
      const statusFilter = req.query.status ? String(req.query.status) : '';
      const dateFilter = req.query.date ? String(req.query.date).trim() : '';

      const snapshot = await chainReader.getSnapshot(150);
      let list = snapshot.rounds.filter((r) => !isDeadEmptyAdminRound(r));
      if (assetFilter) list = list.filter((r) => r.assetId === assetFilter);
      if (durationFilter) list = list.filter((r) => r.duration === durationFilter);
      if (statusFilter) {
        list = list.filter((r) => {
          if (statusFilter === 'open') return r.status === 1 && r.phase === 0;
          if (statusFilter === 'locked') return r.status === 1 && r.phase === 1;
          if (statusFilter === 'settling') return r.status === 1 && r.phase === 2;
          if (statusFilter === 'settled') return r.status === 2;
          return true;
        });
      }
      if (dateFilter) {
        list = list.filter((r) => {
          if (!r.lockTime) return false;
          const d = new Date(r.lockTime * 1000).toISOString().slice(0, 10);
          return d === dateFilter;
        });
      }

      const start = (page - 1) * pageSize;
      res.json({
        rows: list.slice(start, start + pageSize),
        total: list.length,
        page,
        pageSize,
        assets: snapshot.assets,
        readError: snapshot.readError,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  // 4A. Risk settings
  app.get('/api/risk/settings', requireSession, async (req, res) => {
    try {
      const [settings, snapshot] = await Promise.all([
        store.listRiskSettings(),
        chainReader.getSnapshot(1),
      ]);
      const calls = buildMarketSafeCalls({
        marketAddress: snapshot.marketAddress,
        safeAddress: snapshot.safe.address,
        roundCapUsdc: snapshot.roundCapUsdc ?? '500',
        feeBps: 300,
      });
      res.json({
        settings,
        contractOwnedSettings: [
          {
            key: 'round_cap',
            label: 'Round pool cap',
            value: snapshot.roundCapUsdc ? `$${snapshot.roundCapUsdc} USDC` : '--',
            note: 'Change on the Safe',
            safeCall: calls.setRoundCapCall,
          },
          {
            key: 'fee_bps',
            label: 'Protocol fee',
            value: '300 bps (3%)',
            note: 'Change on the Safe',
            safeCall: calls.setFeeBpsCall,
          },
          {
            key: 'stake_limits',
            label: 'Min / max stake per asset',
            value: snapshot.assets
              .map((a) => `${a.ticker}: $${a.minStakeUsdc ?? '--'} / $${a.maxStakeUsdc ?? '--'}`)
              .join(' | '),
            note: 'Change on the Safe',
            safeCall: null,
          },
          {
            key: 'durations',
            label: 'Round durations',
            value: '60s (contract)',
            note: 'Change on the Safe',
            safeCall: null,
          },
        ],
        safeUrl: snapshot.safe.safeUrl,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.post(
    '/api/risk/settings/:key/propose',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const key = String(req.params.key);
      const schema = z.object({ value: z.unknown() });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success || parsed.data.value === undefined) {
        return { status: 400, body: { error: 'value is required', requestId: req.requestId } };
      }

      const currentRows = await store.listRiskSettings();
      const existing = currentRows.find((r) => r.key === key);
      if (!existing) {
        return { status: 404, body: { error: 'Risk setting not found', requestId: req.requestId } };
      }

      const updated = await store.proposeRiskSetting(
        key,
        parsed.data.value,
        req.adminSession!.address,
      );
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'risk_setting.propose',
        target: key,
        oldValue: existing.currentValue,
        newValue: parsed.data.value,
        result: 'pending_confirmation',
      });
      return { status: 200, body: { setting: updated } };
    }),
  );

  app.post(
    '/api/risk/settings/:key/confirm',
    requireSession,
    requireRole('admin'),
    requireRecentResign,
    withIdempotency(async (req) => {
      const key = String(req.params.key);
      const currentRows = await store.listRiskSettings();
      const before = currentRows.find((r) => r.key === key);
      const updated = await store.confirmRiskSetting(key, req.adminSession!.address);
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'risk_setting.confirm',
        target: key,
        oldValue: before?.currentValue ?? null,
        newValue: updated.currentValue,
        result: 'ok',
      });
      return { status: 200, body: { setting: updated } };
    }),
  );

  // 4B. Risk policy markdown versions + diff + publish
  app.get('/api/risk/policy', requireSession, async (req, res) => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
      const data = await store.listRiskPolicyVersions(page, pageSize);

      let diff = null;
      const diffA = req.query.diffA ? Number(req.query.diffA) : null;
      const diffB = req.query.diffB ? Number(req.query.diffB) : null;
      if (diffA && diffB) {
        const [a, b] = await Promise.all([
          store.getRiskPolicyVersion(diffA),
          store.getRiskPolicyVersion(diffB),
        ]);
        if (a && b) {
          diff = {
            fromVersion: a.versionNum,
            toVersion: b.versionNum,
            lines: computeLineDiff(a.markdown, b.markdown),
          };
        }
      }

      res.json({
        rows: data.rows,
        total: data.total,
        page,
        pageSize,
        diff,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.post(
    '/api/risk/policy',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const schema = z.object({
        markdown: z.string().min(10).max(100_000),
        summary: z.string().trim().max(300).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return { status: 400, body: { error: 'Valid markdown is required', requestId: req.requestId } };
      }

      const created = await store.createRiskPolicyDraft({
        markdown: parsed.data.markdown,
        summary: parsed.data.summary,
        createdBy: req.adminSession!.address,
      });

      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'risk_policy.create_version',
        target: `v${created.versionNum}`,
        newValue: { versionNum: created.versionNum, summary: created.summary },
        result: 'draft_saved',
      });

      return { status: 201, body: { version: created } };
    }),
  );

  app.post(
    '/api/risk/policy/:id/publish',
    requireSession,
    requireRole('admin'),
    withIdempotency(async (req) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return { status: 400, body: { error: 'Invalid policy version ID', requestId: req.requestId } };
      }
      const prevPub = await store.getPublishedRiskPolicy();
      const published = await store.publishRiskPolicyVersion(id, req.adminSession!.address);
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'risk_policy.publish',
        target: `v${published.versionNum}`,
        oldValue: prevPub ? `v${prevPub.versionNum}` : null,
        newValue: `v${published.versionNum}`,
        result: 'ok',
      });
      return { status: 200, body: { version: published } };
    }),
  );

  // 5. Incidents + Refund check
  app.get('/api/incidents', requireSession, async (req, res) => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
      const [incData, snapshot] = await Promise.all([
        store.listIncidents(page, pageSize),
        chainReader.getSnapshot(150),
      ]);

      const calls = buildMarketSafeCalls({
        marketAddress: snapshot.marketAddress,
        safeAddress: snapshot.safe.address,
      });

      const nowSec = Math.floor(nowFn() / 1000);
      const refundGraceSec = 300;
      const unrefundedPastWindow = snapshot.rounds.filter(
        (r) =>
          Number(r.totalPoolUsdc) > 0 &&
          r.status !== 2 &&
          r.endTime > 0 &&
          nowSec > r.endTime + refundGraceSec,
      );

      res.json({
        paused: snapshot.paused,
        pauseCall: calls.pauseCall,
        unpauseCall: calls.unpauseCall,
        safeUrl: snapshot.safe.safeUrl,
        rows: incData.rows,
        total: incData.total,
        page,
        pageSize,
        refundCheck: {
          gracePeriodSec: refundGraceSec,
          unrefundedRounds: unrefundedPastWindow,
        },
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.post(
    '/api/incidents',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const schema = z.object({
        title: z.string().trim().min(3).max(200),
        state: z.enum(['normal', 'paused', 'investigating', 'resolved']),
        severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
        initialStep: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return { status: 400, body: { error: 'Invalid incident payload', requestId: req.requestId } };
      }

      const created = await store.createIncident({
        ...parsed.data,
        openedBy: req.adminSession!.address,
      });
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'incident.create',
        target: `incident:${created.id}`,
        newValue: { title: created.title, state: created.state, severity: created.severity },
        result: 'ok',
      });
      return { status: 201, body: { incident: created } };
    }),
  );

  app.post(
    '/api/incidents/:id/steps',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const id = Number(req.params.id);
      const schema = z.object({
        stepNote: z.string().trim().min(2).max(1000),
        nextState: z.enum(['normal', 'paused', 'investigating', 'resolved']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
        return { status: 400, body: { error: 'Invalid incident step payload', requestId: req.requestId } };
      }

      const step = await store.addIncidentStep({
        incidentId: id,
        author: req.adminSession!.address,
        stepNote: parsed.data.stepNote,
        nextState: parsed.data.nextState,
      });
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'incident.step',
        target: `incident:${id}`,
        newValue: { stepNote: parsed.data.stepNote, nextState: parsed.data.nextState ?? null },
        result: 'ok',
      });
      return { status: 201, body: { step } };
    }),
  );

  // 6. Users
  app.get('/api/users', requireSession, async (req, res) => {
    try {
      const q = String(req.query.q ?? '');
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
      const result = await store.searchUsers(q, page, pageSize);
      res.json({ ...result, page, pageSize });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.get('/api/users/:wallet', requireSession, async (req, res) => {
    const check = addressSchema.safeParse(req.params.wallet);
    if (!check.success) {
      sendError(res, req, 400, 'Invalid wallet address');
      return;
    }
    try {
      const [detail, claims] = await Promise.all([
        store.getUserOpsDetail(check.data),
        chainReader.getUserClaimsSummary
          ? chainReader.getUserClaimsSummary(check.data)
          : Promise.resolve(null),
      ]);
      res.json({ ...detail, claims });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.post(
    '/api/users/:wallet/notes',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const check = addressSchema.safeParse(req.params.wallet);
      const bodyCheck = z.object({ note: z.string().trim().min(1).max(1000) }).safeParse(req.body);
      if (!check.success || !bodyCheck.success) {
        return { status: 400, body: { error: 'Valid wallet and note required', requestId: req.requestId } };
      }
      const note = await store.addUserNote(
        check.data,
        bodyCheck.data.note,
        req.adminSession!.address,
      );
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'user.note',
        target: check.data.toLowerCase(),
        newValue: { note: bodyCheck.data.note },
        result: 'ok',
      });
      return { status: 201, body: { note } };
    }),
  );

  app.post(
    '/api/users/:wallet/flags',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const check = addressSchema.safeParse(req.params.wallet);
      const bodyCheck = z.object({ flag: z.string().trim().min(1).max(80) }).safeParse(req.body);
      if (!check.success || !bodyCheck.success) {
        return { status: 400, body: { error: 'Valid wallet and flag required', requestId: req.requestId } };
      }
      const flag = await store.addUserFlag(
        check.data,
        bodyCheck.data.flag,
        req.adminSession!.address,
      );
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'user.flag',
        target: check.data.toLowerCase(),
        newValue: { flag: bodyCheck.data.flag },
        result: 'ok',
      });
      return { status: 201, body: { flag } };
    }),
  );

  app.post(
    '/api/users/:wallet/block',
    requireSession,
    requireRole('editor'),
    withIdempotency(async (req) => {
      const check = addressSchema.safeParse(req.params.wallet);
      const bodyCheck = z
        .object({
          blocked: z.boolean(),
          reason: z.string().trim().min(2).max(500),
        })
        .safeParse(req.body);
      if (!check.success || !bodyCheck.success) {
        return { status: 400, body: { error: 'Valid wallet, blocked flag, and reason required', requestId: req.requestId } };
      }
      const prev = await store.getUserOpsDetail(check.data);
      const block = await store.setUserBlock(
        check.data,
        bodyCheck.data.blocked,
        bodyCheck.data.reason,
        req.adminSession!.address,
      );
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: bodyCheck.data.blocked ? 'user.block' : 'user.unblock',
        target: check.data.toLowerCase(),
        oldValue: prev.block,
        newValue: block,
        result: 'ok',
      });
      return { status: 200, body: { block } };
    }),
  );

  // 7. Admins + Safe multisig status
  app.get('/api/admins', requireSession, async (req, res) => {
    try {
      const [accounts, proposals, snapshot] = await Promise.all([
        store.listAdmins(),
        store.listAdminProposals(),
        chainReader.getSnapshot(1),
      ]);
      res.json({
        accounts,
        proposals,
        safe: snapshot.safe,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.post(
    '/api/admins/proposals',
    requireSession,
    requireRole('admin'),
    withIdempotency(async (req) => {
      const schema = z.object({
        action: z.enum(['add', 'remove', 'role']),
        targetAddress: addressSchema,
        targetRole: z.enum(['viewer', 'editor', 'admin']).nullable().optional(),
        targetLabel: z.string().trim().max(80).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return { status: 400, body: { error: 'Invalid admin proposal payload', requestId: req.requestId } };
      }
      if ((parsed.data.action === 'add' || parsed.data.action === 'role') && !parsed.data.targetRole) {
        return { status: 400, body: { error: 'targetRole is required', requestId: req.requestId } };
      }

      const proposal = await store.createAdminProposal({
        action: parsed.data.action,
        targetAddress: parsed.data.targetAddress,
        targetRole: parsed.data.targetRole ?? null,
        targetLabel: parsed.data.targetLabel,
        proposedBy: req.adminSession!.address,
      });
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: 'admin.propose',
        target: parsed.data.targetAddress.toLowerCase(),
        newValue: proposal,
        result: 'pending_confirmation',
      });
      return { status: 201, body: { proposal } };
    }),
  );

  app.post(
    '/api/admins/proposals/:id/confirm',
    requireSession,
    requireRole('admin'),
    withIdempotency(async (req) => {
      const id = String(req.params.id);
      const resConfirm = await store.confirmAdminProposal(id, req.adminSession!.address);
      await store.appendAudit({
        who: req.adminSession!.address,
        role: req.adminSession!.role,
        action: `admin.${resConfirm.proposal.action}_confirm`,
        target: resConfirm.proposal.targetAddress,
        newValue: resConfirm.updatedAdmin,
        result: 'ok',
      });
      return { status: 200, body: resConfirm };
    }),
  );

  // 8. Audit log + hash chain verifier + CSV export
  app.get('/api/audit', requireSession, async (req, res) => {
    try {
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 25) || 25));
      const data = await store.listAudit({
        who: req.query.who ? String(req.query.who) : undefined,
        action: req.query.action ? String(req.query.action) : undefined,
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
        page,
        pageSize,
      });
      res.json({ ...data, page, pageSize });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.get('/api/audit/verify', requireSession, async (req, res) => {
    try {
      const asc = await store.getAllAuditAsc();
      const check = verifyAuditChain(asc);
      res.json(check);
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.get('/api/audit/export.csv', requireSession, async (req, res) => {
    try {
      const data = await store.listAudit({
        who: req.query.who ? String(req.query.who) : undefined,
        action: req.query.action ? String(req.query.action) : undefined,
        fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
        toDate: req.query.toDate ? String(req.query.toDate) : undefined,
        page: 1,
        pageSize: 1000,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="predock-audit-log.csv"');
      res.send(formatAuditCsv(data.rows));
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  // 9. Analytics (totals only — no individual wallet data)
  app.get('/api/analytics', requireSession, async (req, res) => {
    try {
      const days = Math.min(90, Math.max(1, Number(req.query.days ?? 14) || 14));
      const [dbAnalytics, snapshot] = await Promise.all([
        store.getAnalytics(days),
        chainReader.getSnapshot(150),
      ]);

      const outcomes = {
        upWon: 0,
        downWon: 0,
        refunded: 0,
        pending: 0,
      };
      for (const r of snapshot.rounds) {
        if (isDeadEmptyAdminRound(r)) continue;
        if (r.status !== 2) outcomes.pending += 1;
        else if (r.outcome === 1) outcomes.upWon += 1;
        else if (r.outcome === 2) outcomes.downWon += 1;
        else if (r.outcome === 3) outcomes.refunded += 1;
      }

      res.json({
        days,
        dailyVolume: dbAnalytics.dailyVolume,
        roundOutcomes: outcomes,
        priceRejectionsByReason: dbAnalytics.priceRejectionsByReason,
      });
    } catch (err) {
      const mapped = mapStoreError(err);
      sendError(res, req, mapped.status, mapped.message);
    }
  });

  app.use('/api', (req, res) => {
    sendError(res, req, 404, 'Not found');
  });

  return app;
}
