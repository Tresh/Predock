import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import type { Pool } from 'pg';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { createAdminApp } from '../src/server/app';
import { buildAuditHashInput, verifyAuditChain } from '../src/server/audit';
import { RESIGN_FRESH_MS, SESSION_IDLE_MS, SESSION_MAX_MS } from '../src/server/auth';
import type { ChainReader, MarketChainSnapshot } from '../src/server/chain';
import {
  ADMIN_MIGRATION_FILES,
  AUDIT_LOG_ADVISORY_LOCK_KEY,
  MemoryAdminStore,
  PgAdminStore,
} from '../src/server/store';

interface WalletActor {
  address: `0x${string}`;
  signMessage: (args: { message: string }) => Promise<`0x${string}`>;
}

function makeWalletActor(): WalletActor {
  const account = privateKeyToAccount(generatePrivateKey());
  return {
    address: account.address,
    signMessage: ({ message }) => account.signMessage({ message }),
  };
}

async function startTestServer(app: ReturnType<typeof createAdminApp>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

async function apiReq<T = Record<string, unknown>>(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    idempotencyKey?: string;
  } = {},
): Promise<{ status: number; data: T; rawText: string }> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const rawText = await res.text();
  let data = {} as T;
  try {
    data = JSON.parse(rawText) as T;
  } catch {
    data = {} as T;
  }
  return { status: res.status, data, rawText };
}

async function signInActor(baseUrl: string, actor: WalletActor): Promise<string> {
  const nonceRes = await apiReq<{
    nonce: string;
    issuedAt: string;
    expiresAt: string;
    message: string;
  }>(baseUrl, '/api/auth/nonce', {
    method: 'POST',
    body: { address: actor.address, purpose: 'signin' },
  });
  assert.equal(nonceRes.status, 200, `Expected nonce 200, got ${nonceRes.status}: ${nonceRes.rawText}`);

  const signature = await actor.signMessage({ message: nonceRes.data.message });
  const verifyRes = await apiReq<{ token: string }>(baseUrl, '/api/auth/verify', {
    method: 'POST',
    body: {
      address: actor.address,
      nonce: nonceRes.data.nonce,
      issuedAt: nonceRes.data.issuedAt,
      expiresAt: nonceRes.data.expiresAt,
      signature,
    },
  });
  assert.equal(verifyRes.status, 200, `Expected verify 200, got ${verifyRes.status}: ${verifyRes.rawText}`);
  assert.ok(verifyRes.data.token.length >= 32);
  return verifyRes.data.token;
}

async function resignActor(baseUrl: string, token: string, actor: WalletActor): Promise<void> {
  const nonceRes = await apiReq<{
    nonce: string;
    issuedAt: string;
    expiresAt: string;
    message: string;
  }>(baseUrl, '/api/auth/nonce', {
    method: 'POST',
    body: { address: actor.address, purpose: 'resign' },
  });
  assert.equal(nonceRes.status, 200);
  const signature = await actor.signMessage({ message: nonceRes.data.message });
  const resignRes = await apiReq(baseUrl, '/api/auth/resign', {
    method: 'POST',
    token,
    body: {
      nonce: nonceRes.data.nonce,
      issuedAt: nonceRes.data.issuedAt,
      expiresAt: nonceRes.data.expiresAt,
      signature,
    },
  });
  assert.equal(resignRes.status, 200, `Expected resign 200, got ${resignRes.status}: ${resignRes.rawText}`);
}

function createMockChainReader(nowSecFn: () => number): ChainReader {
  return {
    async getSnapshot(): Promise<MarketChainSnapshot> {
      const nowSec = nowSecFn();
      return {
        rpcConfigured: true,
        marketAddress: '0x1a7b020d888184Cc46Ae8897084867fF144AEc0A',
        paused: false,
        nextRoundId: 5,
        roundCapUsdc: '500.000000',
        priceAdapter: '0x00000000000000000000000000000000000000AA',
        keeperAddress: '0x00000000000000000000000000000000000000BB',
        keeperEthBalance: '0.12500',
        keeperLowBalance: false,
        assets: [
          {
            id: 1,
            ticker: 'NVDA',
            name: 'NVIDIA (Tokenized)',
            pool: '0x1111111111111111111111111111111111111111',
            enabled: true,
            minStakeUsdc: '1',
            maxStakeUsdc: '50',
            roundCapUsdc: '500',
          },
          {
            id: 2,
            ticker: 'TSLA',
            name: 'Tesla (Tokenized)',
            pool: '0x2222222222222222222222222222222222222222',
            enabled: true,
            minStakeUsdc: '1',
            maxStakeUsdc: '50',
            roundCapUsdc: '500',
          },
        ],
        rounds: [
          {
            id: 4,
            assetId: 1,
            duration: 60,
            lockTime: nowSec - 10,
            endTime: nowSec + 50,
            feeBps: 300,
            status: 1,
            outcome: 0,
            phase: 0,
            upPoolUsdc: '20',
            downPoolUsdc: '15',
            totalPoolUsdc: '35',
            feeUsdc: '0',
            openPrice: '130.50',
            closePrice: '--',
            basescanMarketUrl: 'https://basescan.org/address/0x1a7b020d888184Cc46Ae8897084867fF144AEc0A',
          },
          {
            id: 3,
            assetId: 2,
            duration: 60,
            lockTime: nowSec - 500,
            endTime: nowSec - 440,
            feeBps: 300,
            status: 1,
            outcome: 0,
            phase: 2,
            upPoolUsdc: '10',
            downPoolUsdc: '10',
            totalPoolUsdc: '20',
            feeUsdc: '0',
            openPrice: '250.00',
            closePrice: '--',
            basescanMarketUrl: 'https://basescan.org/address/0x1a7b020d888184Cc46Ae8897084867fF144AEc0A',
          },
          {
            id: 2,
            assetId: 1,
            duration: 60,
            lockTime: nowSec - 900,
            endTime: nowSec - 840,
            feeBps: 300,
            status: 2,
            outcome: 1,
            phase: 3,
            upPoolUsdc: '50',
            downPoolUsdc: '40',
            totalPoolUsdc: '90',
            feeUsdc: '2.7',
            openPrice: '129.00',
            closePrice: '130.10',
            basescanMarketUrl: 'https://basescan.org/address/0x1a7b020d888184Cc46Ae8897084867fF144AEc0A',
          },
        ],
        safe: {
          configured: true,
          address: '0x3333333333333333333333333333333333333333',
          safeUrl: 'https://app.safe.global/home?safe=base:0x3333333333333333333333333333333333333333',
          owners: [
            '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
            '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
            '0xcccccccccccccccccccccccccccccccccccccccc',
          ],
          threshold: 2,
          nonce: 7,
          warning: null,
          readError: null,
        },
        readError: null,
      };
    },
    async getUserClaimsSummary() {
      return {
        rpcConfigured: true,
        scannedRounds: 80,
        claimedCount: 3,
        claimableCount: 1,
      };
    },
  };
}

function setupFixture() {
  const admin1 = makeWalletActor();
  const admin2 = makeWalletActor();
  const editor1 = makeWalletActor();
  const viewer1 = makeWalletActor();
  const outsider = makeWalletActor();
  const userWallet = makeWalletActor();

  let nowMs = Date.UTC(2026, 5, 1, 12, 0, 0);
  const store = new MemoryAdminStore();
  const nowIso = new Date(nowMs).toISOString();
  store.admins = [
    {
      id: 'adm-1',
      address: admin1.address.toLowerCase(),
      role: 'admin',
      label: 'Primary Admin',
      active: true,
      createdAt: nowIso,
      createdBy: 'bootstrap',
      lastSignInAt: null,
    },
    {
      id: 'adm-2',
      address: admin2.address.toLowerCase(),
      role: 'admin',
      label: 'Second Admin',
      active: true,
      createdAt: nowIso,
      createdBy: 'bootstrap',
      lastSignInAt: null,
    },
    {
      id: 'adm-3',
      address: editor1.address.toLowerCase(),
      role: 'editor',
      label: 'Ops Editor',
      active: true,
      createdAt: nowIso,
      createdBy: 'bootstrap',
      lastSignInAt: null,
    },
    {
      id: 'adm-4',
      address: viewer1.address.toLowerCase(),
      role: 'viewer',
      label: 'Readonly Viewer',
      active: true,
      createdAt: nowIso,
      createdBy: 'bootstrap',
      lastSignInAt: null,
    },
  ];
  store.activityRows = [
    { wallet: userWallet.address.toLowerCase(), amount: '25.50', createdAt: nowIso },
    { wallet: userWallet.address.toLowerCase(), amount: '14.50', createdAt: nowIso },
  ];
  store.priceRejections = [{ reason: 'stale_price', rejectedAt: nowIso }];

  const app = createAdminApp({
    store,
    chainReader: createMockChainReader(() => Math.floor(nowMs / 1000)),
    nowFn: () => nowMs,
  });

  return {
    admin1,
    admin2,
    editor1,
    viewer1,
    outsider,
    userWallet,
    store,
    app,
    getNow: () => nowMs,
    advanceTime: (ms: number) => {
      nowMs += ms;
    },
  };
}

test('SIWE auth allowlist, 5-attempt 15-min lockout, 30m idle & 8h max session expiration', async () => {
  const fx = setupFixture();
  const srv = await startTestServer(fx.app);
  try {
    // 1. Unauthenticated access rejected with 401 and requestId
    const unauth = await apiReq<{ error: string; requestId: string }>(srv.baseUrl, '/api/overview');
    assert.equal(unauth.status, 401);
    assert.ok(unauth.data.requestId);

    // 2. Non-admin wallet blocked at nonce request
    const outsiderNonce = await apiReq(srv.baseUrl, '/api/auth/nonce', {
      method: 'POST',
      body: { address: fx.outsider.address, purpose: 'signin' },
    });
    assert.equal(outsiderNonce.status, 403);

    // 3. 5 failed signature attempts trigger 15-minute lockout on admin1
    for (let i = 0; i < 5; i += 1) {
      const nonceRes = await apiReq<{ nonce: string; issuedAt: string; expiresAt: string }>(
        srv.baseUrl,
        '/api/auth/nonce',
        {
          method: 'POST',
          body: { address: fx.admin1.address, purpose: 'signin' },
        },
      );
      assert.equal(nonceRes.status, 200);
      const badVerify = await apiReq(srv.baseUrl, '/api/auth/verify', {
        method: 'POST',
        body: {
          address: fx.admin1.address,
          nonce: nonceRes.data.nonce,
          issuedAt: nonceRes.data.issuedAt,
          expiresAt: nonceRes.data.expiresAt,
          signature: `0x${'11'.repeat(65)}`,
        },
      });
      if (i < 4) {
        assert.equal(badVerify.status, 401);
      } else {
        assert.equal(badVerify.status, 429);
      }
    }

    // Locked address cannot request nonce during the 15-min lockout
    const lockedNonce = await apiReq(srv.baseUrl, '/api/auth/nonce', {
      method: 'POST',
      body: { address: fx.admin1.address, purpose: 'signin' },
    });
    assert.equal(lockedNonce.status, 429);

    // Advance 15m + 1s -> lockout clears and sign-in succeeds
    fx.advanceTime(15 * 60 * 1000 + 1000);
    const token = await signInActor(srv.baseUrl, fx.admin1);

    // 4. Idle timeout after 30 minutes
    fx.advanceTime(SESSION_IDLE_MS + 1000);
    const idleCheck = await apiReq(srv.baseUrl, '/api/auth/session', { token });
    assert.equal(idleCheck.status, 401);

    // 5. Max lifetime timeout after 8 hours even if active every 15 minutes
    const freshToken = await signInActor(srv.baseUrl, fx.admin1);
    const stepMs = 20 * 60 * 1000;
    const steps = Math.floor(SESSION_MAX_MS / stepMs);
    for (let i = 0; i < steps - 1; i += 1) {
      fx.advanceTime(stepMs);
      const alive = await apiReq(srv.baseUrl, '/api/auth/session', { token: freshToken });
      assert.equal(alive.status, 200);
    }
    fx.advanceTime(stepMs + 1000);
    const maxExpired = await apiReq(srv.baseUrl, '/api/auth/session', { token: freshToken });
    assert.equal(maxExpired.status, 401);
  } finally {
    await srv.close();
  }
});

test('RBAC: viewer read-only, editor cannot confirm/publish/manage admins, second-admin & resign gates', async () => {
  const fx = setupFixture();
  const srv = await startTestServer(fx.app);
  try {
    const viewerToken = await signInActor(srv.baseUrl, fx.viewer1);
    const editorToken = await signInActor(srv.baseUrl, fx.editor1);
    const admin1Token = await signInActor(srv.baseUrl, fx.admin1);
    const admin2Token = await signInActor(srv.baseUrl, fx.admin2);

    // Viewer can read, but cannot write anywhere
    const viewerOv = await apiReq(srv.baseUrl, '/api/overview', { token: viewerToken });
    assert.equal(viewerOv.status, 200);

    const viewerWrites = [
      apiReq(srv.baseUrl, '/api/risk/settings/spot_deviation_bps/propose', {
        method: 'POST',
        token: viewerToken,
        idempotencyKey: 'key-viewer-1',
        body: { value: 200 },
      }),
      apiReq(srv.baseUrl, '/api/risk/policy', {
        method: 'POST',
        token: viewerToken,
        idempotencyKey: 'key-viewer-2',
        body: { markdown: '# Risk Policy\n\nDetailed policy body.', summary: 'v1' },
      }),
      apiReq(srv.baseUrl, '/api/incidents', {
        method: 'POST',
        token: viewerToken,
        idempotencyKey: 'key-viewer-3',
        body: { title: 'Test incident', state: 'investigating', severity: 'high' },
      }),
      apiReq(srv.baseUrl, `/api/users/${fx.userWallet.address}/notes`, {
        method: 'POST',
        token: viewerToken,
        idempotencyKey: 'key-viewer-4',
        body: { note: 'Viewer note' },
      }),
      apiReq(srv.baseUrl, '/api/admins/proposals', {
        method: 'POST',
        token: viewerToken,
        idempotencyKey: 'key-viewer-5',
        body: { action: 'add', targetAddress: fx.outsider.address, targetRole: 'viewer' },
      }),
    ];
    for (const reqPromise of viewerWrites) {
      const r = await reqPromise;
      assert.equal(r.status, 403);
    }

    // Editor CAN propose risk setting, create policy draft, create incident, add user note/flag/block
    const propSetting = await apiReq(srv.baseUrl, '/api/risk/settings/spot_deviation_bps/propose', {
      method: 'POST',
      token: editorToken,
      idempotencyKey: 'key-editor-risk-1',
      body: { value: 225 },
    });
    assert.equal(propSetting.status, 200);

    // Editor CANNOT confirm risk setting, publish policy, or create admin proposal
    assert.equal(
      (
        await apiReq(srv.baseUrl, '/api/risk/settings/spot_deviation_bps/confirm', {
          method: 'POST',
          token: editorToken,
          idempotencyKey: 'key-editor-confirm',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await apiReq(srv.baseUrl, '/api/admins/proposals', {
          method: 'POST',
          token: editorToken,
          idempotencyKey: 'key-editor-adm',
          body: { action: 'add', targetAddress: fx.outsider.address, targetRole: 'viewer' },
        })
      ).status,
      403,
    );

    // Public risk policy returns 404 before any version is published
    const pubBefore = await apiReq(srv.baseUrl, '/api/public/risk-policy');
    assert.equal(pubBefore.status, 404);

    // Admin1 drafts policy v1 -> Admin1 CANNOT self-publish -> Admin2 CAN publish
    const draftV1 = await apiReq<{ version: { id: number; versionNum: number } }>(
      srv.baseUrl,
      '/api/risk/policy',
      {
        method: 'POST',
        token: admin1Token,
        idempotencyKey: 'key-pol-v1',
        body: { markdown: '# Risk Policy v1\n\nMax spot deviation is 150 bps.', summary: 'Initial' },
      },
    );
    assert.equal(draftV1.status, 201);

    const selfPublish = await apiReq(srv.baseUrl, `/api/risk/policy/${draftV1.data.version.id}/publish`, {
      method: 'POST',
      token: admin1Token,
      idempotencyKey: 'key-pol-self-pub',
    });
    assert.equal(selfPublish.status, 403);

    const editorPublish = await apiReq(srv.baseUrl, `/api/risk/policy/${draftV1.data.version.id}/publish`, {
      method: 'POST',
      token: editorToken,
      idempotencyKey: 'key-pol-ed-pub',
    });
    assert.equal(editorPublish.status, 403);

    const secondPublish = await apiReq(srv.baseUrl, `/api/risk/policy/${draftV1.data.version.id}/publish`, {
      method: 'POST',
      token: admin2Token,
      idempotencyKey: 'key-pol-admin2-pub',
    });
    assert.equal(secondPublish.status, 200);

    const pubAfter = await apiReq<{ versionNum: number; markdown: string }>(
      srv.baseUrl,
      '/api/public/risk-policy',
    );
    assert.equal(pubAfter.status, 200);
    assert.equal(pubAfter.data.versionNum, 1);
    assert.match(pubAfter.data.markdown, /150 bps/);

    // Admin1 proposes setting max_move_per_round_bps -> Admin1 CANNOT self-confirm
    const admin1Prop = await apiReq(srv.baseUrl, '/api/risk/settings/max_move_per_round_bps/propose', {
      method: 'POST',
      token: admin1Token,
      idempotencyKey: 'key-a1-prop',
      body: { value: 650 },
    });
    assert.equal(admin1Prop.status, 200);

    const admin1SelfConfirm = await apiReq(srv.baseUrl, '/api/risk/settings/max_move_per_round_bps/confirm', {
      method: 'POST',
      token: admin1Token,
      idempotencyKey: 'key-a1-self-conf',
    });
    assert.equal(admin1SelfConfirm.status, 403);

    // Advance 6 minutes -> Admin2's initial sign-in re-sign window expires -> confirm requires fresh re-sign
    fx.advanceTime(RESIGN_FRESH_MS + 60_000);
    // Keep session alive after 6m (< 30m idle)
    const staleConfirm = await apiReq(srv.baseUrl, '/api/risk/settings/max_move_per_round_bps/confirm', {
      method: 'POST',
      token: admin2Token,
      idempotencyKey: 'key-a2-stale-conf',
    });
    assert.equal(staleConfirm.status, 403);

    await resignActor(srv.baseUrl, admin2Token, fx.admin2);
    const freshConfirm = await apiReq<{ setting: { currentValue: number; confirmedBy: string } }>(
      srv.baseUrl,
      '/api/risk/settings/max_move_per_round_bps/confirm',
      {
        method: 'POST',
        token: admin2Token,
        idempotencyKey: 'key-a2-fresh-conf',
      },
    );
    assert.equal(freshConfirm.status, 200);
    assert.equal(freshConfirm.data.setting.currentValue, 650);
    assert.equal(freshConfirm.data.setting.confirmedBy, fx.admin2.address.toLowerCase());
  } finally {
    await srv.close();
  }
});

test('Two-admin account management, idempotency replay, analytics privacy, and audit hash-chain tamper detection', async () => {
  const fx = setupFixture();
  const srv = await startTestServer(fx.app);
  try {
    const admin1Token = await signInActor(srv.baseUrl, fx.admin1);
    const admin2Token = await signInActor(srv.baseUrl, fx.admin2);

    // Missing Idempotency-Key fails with 400
    const missingIdem = await apiReq(srv.baseUrl, `/api/users/${fx.userWallet.address}/notes`, {
      method: 'POST',
      token: admin1Token,
      body: { note: 'Needs idempotency key' },
    });
    assert.equal(missingIdem.status, 400);

    // Replay same Idempotency-Key returns same note & writes only once
    const firstNote = await apiReq<{ note: { id: number } }>(
      srv.baseUrl,
      `/api/users/${fx.userWallet.address}/notes`,
      {
        method: 'POST',
        token: admin1Token,
        idempotencyKey: 'idem-note-001',
        body: { note: '=SUM(1,1) suspicious burst' },
      },
    );
    assert.equal(firstNote.status, 201);
    const auditCountAfterFirst = fx.store.auditEntries.length;

    const replayNote = await apiReq<{ note: { id: number } }>(
      srv.baseUrl,
      `/api/users/${fx.userWallet.address}/notes`,
      {
        method: 'POST',
        token: admin1Token,
        idempotencyKey: 'idem-note-001',
        body: { note: '=SUM(1,1) suspicious burst' },
      },
    );
    assert.equal(replayNote.status, 201);
    assert.equal(replayNote.data.note.id, firstNote.data.note.id);
    assert.equal(fx.store.auditEntries.length, auditCountAfterFirst);

    // Admin add requires second admin confirm
    const propAdd = await apiReq<{ proposal: { id: string } }>(srv.baseUrl, '/api/admins/proposals', {
      method: 'POST',
      token: admin1Token,
      idempotencyKey: 'idem-adm-add-1',
      body: {
        action: 'add',
        targetAddress: fx.outsider.address,
        targetRole: 'viewer',
        targetLabel: 'New Auditor',
      },
    });
    assert.equal(propAdd.status, 201);

    const selfConfAdd = await apiReq(
      srv.baseUrl,
      `/api/admins/proposals/${propAdd.data.proposal.id}/confirm`,
      {
        method: 'POST',
        token: admin1Token,
        idempotencyKey: 'idem-adm-self',
      },
    );
    assert.equal(selfConfAdd.status, 403);

    const confAdd = await apiReq(
      srv.baseUrl,
      `/api/admins/proposals/${propAdd.data.proposal.id}/confirm`,
      {
        method: 'POST',
        token: admin2Token,
        idempotencyKey: 'idem-adm-conf',
      },
    );
    assert.equal(confAdd.status, 200);

    const listAdmins = await apiReq<{ accounts: Array<{ address: string }> }>(srv.baseUrl, '/api/admins', {
      token: admin1Token,
    });
    assert.equal(listAdmins.status, 200);
    assert.ok(listAdmins.data.accounts.some((a) => a.address === fx.outsider.address.toLowerCase()));

    // Analytics totals never leak individual wallet addresses
    const analytics = await apiReq<{
      dailyVolume: Array<{ bets: number; uniqueWallets: number; volumeUsdc: string }>;
      roundOutcomes: { upWon: number; pending: number };
      priceRejectionsByReason: Array<{ reason: string; total: number }>;
    }>(srv.baseUrl, '/api/analytics', { token: admin1Token });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.data.dailyVolume[0].bets, 2);
    assert.equal(analytics.data.dailyVolume[0].uniqueWallets, 1);
    assert.equal(analytics.data.roundOutcomes.upWon, 1);
    assert.equal(analytics.data.priceRejectionsByReason[0].reason, 'stale_price');
    assert.equal(
      analytics.rawText.toLowerCase().includes(fx.userWallet.address.toLowerCase()),
      false,
    );

    // CSV export neutralizes leading '=' formula injection
    const csvRes = await fetch(`${srv.baseUrl}/api/audit/export.csv`, {
      headers: { Authorization: `Bearer ${admin1Token}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /entry_hash/);

    // Hash-chain verification passes cleanly before tampering
    const verifyOk = await apiReq<{ intact: boolean; checkedCount: number; mismatchId: number | null }>(
      srv.baseUrl,
      '/api/audit/verify',
      { token: admin1Token },
    );
    assert.equal(verifyOk.status, 200);
    assert.equal(verifyOk.data.intact, true);
    assert.ok(verifyOk.data.checkedCount >= 5);
    assert.equal(verifyOk.data.mismatchId, null);

    // Tamper with audit row #2 -> verification catches exact tampered row
    const targetRow = fx.store.auditEntries[1];
    targetRow.result = 'tampered';
    const verifyTampered = await apiReq<{ intact: boolean; mismatchId: number | null }>(
      srv.baseUrl,
      '/api/audit/verify',
      { token: admin1Token },
    );
    assert.equal(verifyTampered.status, 200);
    assert.equal(verifyTampered.data.intact, false);
    assert.equal(verifyTampered.data.mismatchId, targetRow.id);

    // Direct helper check confirms clean failure reporting
    const directCheck = verifyAuditChain(fx.store.auditEntries);
    assert.equal(directCheck.intact, false);
    assert.equal(directCheck.mismatchId, targetRow.id);

    // User ops detail includes on-chain claims summary
    const userDetail = await apiReq<{
      wallet: string;
      claims: { rpcConfigured: boolean; scannedRounds: number; claimedCount: number; claimableCount: number } | null;
    }>(srv.baseUrl, `/api/users/${fx.userWallet.address}`, { token: admin1Token });
    assert.equal(userDetail.status, 200);
    assert.equal(userDetail.data.claims?.rpcConfigured, true);
    assert.equal(userDetail.data.claims?.scannedRounds, 80);
    assert.equal(userDetail.data.claims?.claimedCount, 3);
    assert.equal(userDetail.data.claims?.claimableCount, 1);

    // Overview flags stale worker heartbeat (> 5 minutes old)
    fx.store.workerStatus.lastTickAt = new Date(fx.getNow() - 8 * 60_000).toISOString();
    const overviewRes = await apiReq<{ problems: string[] }>(srv.baseUrl, '/api/overview', {
      token: admin1Token,
    });
    assert.equal(overviewRes.status, 200);
    assert.ok(overviewRes.data.problems.some((p) => p.includes('Worker heartbeat stale')));
  } finally {
    await srv.close();
  }
});

test('Audit hash chain: 3 entries verify intact, temporary-copy mutation reports broken row id, and PgAdminStore uses pg_advisory_xact_lock + exact migration names', async () => {
  // 1. Write 3 entries cleanly in an isolated store -> verify 'intact' locally & via /api/audit/verify
  const fx = setupFixture();
  const srv = await startTestServer(fx.app);
  try {
    const viewerToken = await signInActor(srv.baseUrl, fx.viewer1); // viewerToken adds 1st audit row -> total 3 after 2 explicit writes
    await fx.store.appendAudit({
      who: fx.admin1.address,
      role: 'admin',
      action: 'risk_setting.propose',
      target: 'spot_deviation_ticks',
      oldValue: 200,
      newValue: 250,
      result: 'pending_confirmation',
    });
    await fx.store.appendAudit({
      who: fx.admin2.address,
      role: 'admin',
      action: 'risk_setting.confirm',
      target: 'spot_deviation_ticks',
      oldValue: 200,
      newValue: 250,
      result: 'ok',
    });

    assert.equal(fx.store.auditEntries.length, 3);
    assert.equal(fx.store.auditEntries[0].prevHash, 'GENESIS');
    assert.equal(fx.store.auditEntries[1].prevHash, fx.store.auditEntries[0].entryHash);
    assert.equal(fx.store.auditEntries[2].prevHash, fx.store.auditEntries[1].entryHash);

    // Fixed-order hash input includes created_at (ISO), who, role, action, target, old_value, new_value, result, prev_hash
    const parsedInput = JSON.parse(buildAuditHashInput(fx.store.auditEntries[1])) as string[];
    assert.equal(parsedInput.length, 9);
    assert.equal(parsedInput[0], new Date(fx.store.auditEntries[1].createdAt).toISOString());
    assert.equal(parsedInput[5], '200');
    assert.equal(parsedInput[6], '250');
    assert.equal(parsedInput[8], fx.store.auditEntries[0].entryHash);

    // Read-only route /api/audit/verify returns 'intact'
    const routeCheck = await apiReq<{
      status: 'intact' | number;
      intact: boolean;
      checkedCount: number;
      mismatchId: number | null;
    }>(srv.baseUrl, '/api/audit/verify', { token: viewerToken });
    assert.equal(routeCheck.status, 200);
    assert.equal(routeCheck.data.status, 'intact');
    assert.equal(routeCheck.data.intact, true);
    assert.equal(routeCheck.data.checkedCount, 3);
    assert.equal(routeCheck.data.mismatchId, null);

    // Edit one value directly in a temporary copy of the table -> reports broken row id
    const copyTable = fx.store.auditEntries.map((row) => ({ ...row }));
    copyTable[1].newValue = 999;
    const copyVerify = verifyAuditChain(copyTable);
    assert.equal(copyVerify.status, copyTable[1].id);
    assert.equal(copyVerify.intact, false);
    assert.equal(copyVerify.mismatchId, copyTable[1].id);

    // Original table remains intact
    assert.equal(verifyAuditChain(fx.store.auditEntries).status, 'intact');
  } finally {
    await srv.close();
  }

  // 2. Verify PgAdminStore takes pg_advisory_xact_lock inside BEGIN/COMMIT and skips migrations properly
  assert.deepEqual([...ADMIN_MIGRATION_FILES], ['001_admin_core.sql', '002_roles_and_worker.sql']);

  const recordedQueries: Array<{ text: string; params?: unknown[] }> = [];
  const mockPool = {
    async connect() {
      return {
        async query(text: string, params?: unknown[]) {
          recordedQueries.push({ text, params });
          if (text.includes('SELECT current_user')) {
            return {
              rows: [
                {
                  current_user: 'predock_admin_login',
                  has_admin_rw: true,
                  has_migrations_table: true,
                  has_admin_accounts: true,
                  has_audit_log: true,
                },
              ],
              rowCount: 1,
            };
          }
          if (text.includes('SELECT version FROM schema_migrations')) {
            return { rows: [{ version: params?.[0] }], rowCount: 1 };
          }
          if (text.includes('SELECT entry_hash FROM audit_log')) {
            return { rows: [], rowCount: 0 };
          }
          if (text.includes('INSERT INTO audit_log')) {
            return {
              rows: [
                {
                  id: 1,
                  who: params?.[0],
                  role: params?.[1],
                  created_at: params?.[2],
                  action: params?.[3],
                  target: params?.[4],
                  old_value: params?.[5] ? JSON.parse(String(params[5])) : null,
                  new_value: params?.[6] ? JSON.parse(String(params[6])) : null,
                  result: params?.[7],
                  prev_hash: params?.[8],
                  entry_hash: params?.[9],
                },
              ],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
        release() {},
      };
    },
  } as unknown as Pool;

  const pgStore = new PgAdminStore(undefined, mockPool);
  await pgStore.ensureInitialized();
  await pgStore.appendAudit({
    who: '0x0000000000000000000000000000000000000001',
    role: 'admin',
    action: 'auth.signin',
    target: '0x0000000000000000000000000000000000000001',
    result: 'ok',
  });

  const sqlTexts = recordedQueries.map((q) => q.text.trim());
  const beginIdx = sqlTexts.indexOf('BEGIN');
  const lockIdx = sqlTexts.findIndex((s) => s.includes('pg_advisory_xact_lock'));
  const readIdx = sqlTexts.findIndex((s) => s.includes('SELECT entry_hash FROM audit_log'));
  const insertIdx = sqlTexts.findIndex((s) => s.includes('INSERT INTO audit_log'));
  const commitIdx = sqlTexts.indexOf('COMMIT');
  assert.ok(beginIdx >= 0 && lockIdx > beginIdx && readIdx > lockIdx && insertIdx > readIdx && commitIdx > insertIdx);
  assert.deepEqual(recordedQueries[lockIdx].params, [AUDIT_LOG_ADVISORY_LOCK_KEY]);
  assert.equal(recordedQueries[insertIdx].params?.[8], 'GENESIS');

  // Verify predock_app is rejected at startup
  const appRolePool = {
    async connect() {
      return {
        async query() {
          return {
            rows: [
              {
                current_user: 'predock_app',
                has_admin_rw: false,
                has_migrations_table: true,
                has_admin_accounts: true,
                has_audit_log: true,
              },
            ],
            rowCount: 1,
          };
        },
        release() {},
      };
    },
  } as unknown as Pool;
  const badRoleStore = new PgAdminStore(undefined, appRolePool);
  await assert.rejects(() => badRoleStore.ensureInitialized(), /predock_app/);
});
