import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WAKE_ERROR_MESSAGE,
  WAKE_TIMEOUT_MS,
  WorkerWakeClient,
  isNotAwakeResponse,
  isWakeWaitingTimedOut,
  parseRetryAfterMs,
  resolveWorkerBaseUrl,
} from './workerWake';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

test('resolveWorkerBaseUrl uses override / env URL without trailing slash', () => {
  assert.equal(
    resolveWorkerBaseUrl('https://custom-worker.example.com///'),
    'https://custom-worker.example.com',
  );
  assert.equal(resolveWorkerBaseUrl().startsWith('https://'), true);
});

test('WorkerWakeClient throttles visit wakes to once per minute per asset', async () => {
  let nowMs = 1_000_000;
  const calls: string[] = [];

  const client = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com/',
    nowFn: () => nowMs,
    fetchFn: async (input) => {
      calls.push(String(input));
      return jsonResponse({ ok: true, awake: true });
    },
  });

  await client.wakeOnVisit(1);
  await client.wakeOnVisit(1);
  await client.wakeOnVisit(2);
  assert.deepEqual(calls, [
    'https://worker.example.com/wake/1',
    'https://worker.example.com/wake/2',
  ]);

  nowMs += 59_999;
  await client.wakeOnVisit(1);
  assert.equal(calls.length, 2);

  nowMs += 1;
  await client.wakeOnVisit(1);
  assert.equal(calls.length, 3);
  assert.equal(calls[2], 'https://worker.example.com/wake/1');
});

test('WorkerWakeClient wakes immediately after a confirmed bet even within 1 minute of visit', async () => {
  let nowMs = 2_000_000;
  const calls: string[] = [];

  const client = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    nowFn: () => nowMs,
    fetchFn: async (input) => {
      calls.push(String(input));
      return jsonResponse({ ok: true, awake: true });
    },
  });

  await client.wakeOnVisit(1);
  nowMs += 5_000;
  await client.wakeAfterBet(1);

  assert.deepEqual(calls, [
    'https://worker.example.com/wake/1',
    'https://worker.example.com/wake/1',
  ]);
});

test('WorkerWakeClient handles 429 by marking failure, waiting Retry-After, and stopping automatic calls', async () => {
  let nowMs = 3_000_000;
  const calls: string[] = [];
  const sleeps: number[] = [];

  const client = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    nowFn: () => nowMs,
    sleepFn: async (ms) => {
      sleeps.push(ms);
      nowMs += ms;
    },
    fetchFn: async (input) => {
      calls.push(String(input));
      return new Response('Too many requests', {
        status: 429,
        headers: { 'Retry-After': '15' },
      });
    },
  });

  const statusAfter429 = await client.wakeOnVisit(1);
  assert.deepEqual(sleeps, [15_000]);
  assert.equal(calls.length, 1);
  assert.equal(statusAfter429.paused, true);
  assert.equal(statusAfter429.failed, true);
  assert.equal(statusAfter429.message, WAKE_ERROR_MESSAGE);
  assert.equal(statusAfter429.notAwakeYet, true);

  // Additional automatic visit/bet wakes still blocked while within Retry-After cooldown
  const client2Calls: string[] = [];
  let t = 5_000_000;
  const client2 = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    nowFn: () => t,
    sleepFn: async () => {},
    fetchFn: async (input) => {
      client2Calls.push(String(input));
      return new Response('Too many requests', {
        status: 429,
        headers: { 'Retry-After': '30' },
      });
    },
  });
  await client2.wakeOnVisit(1);
  t += 10_000;
  await client2.wakeOnVisit(2);
  await client2.wakeAfterBet(1);
  assert.equal(client2Calls.length, 1);
});

test('WorkerWakeClient marks network/CORS errors and HTTP 5xx failures and supports manual retry', async () => {
  let nowMs = 6_000_000;
  let mode: 'reject' | '502' | 'ok' = 'reject';

  const client = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    nowFn: () => nowMs,
    fetchFn: async () => {
      if (mode === 'reject') {
        throw new TypeError('Failed to fetch (CORS / network error)');
      }
      if (mode === '502') {
        return new Response('Bad Gateway', { status: 502 });
      }
      return jsonResponse({ ok: true, awake: true });
    },
  });

  const networkFail = await client.wakeOnVisit(3);
  assert.equal(networkFail.failed, true);
  assert.equal(networkFail.inFlight, false);
  assert.equal(networkFail.wakeSucceededAtMs, null);
  assert.equal(networkFail.message, WAKE_ERROR_MESSAGE);

  mode = '502';
  const httpFail = await client.retry(3);
  assert.equal(httpFail.failed, true);
  assert.equal(httpFail.wakeSucceededAtMs, null);
  assert.equal(httpFail.message, WAKE_ERROR_MESSAGE);

  mode = 'ok';
  nowMs += 2_000;
  const recovered = await client.retry(3);
  assert.equal(recovered.failed, false);
  assert.equal(recovered.awake, true);
  assert.equal(recovered.wakeSucceededAtMs, nowMs);
});

test('WorkerWakeClient tracks 150s waiting timeout cleanly and resets on retry or open round', async () => {
  let nowMs = 8_000_000;
  const client = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    nowFn: () => nowMs,
    fetchFn: async () => jsonResponse({ ok: true, awake: false }),
  });

  const status = await client.wakeOnVisit(1);
  assert.equal(status.failed, false);
  assert.equal(status.notAwakeYet, true);
  assert.equal(status.wakeSucceededAtMs, 8_000_000);

  assert.equal(isWakeWaitingTimedOut(status, 8_000_000 + WAKE_TIMEOUT_MS - 1), false);
  assert.equal(isWakeWaitingTimedOut(status, 8_000_000 + WAKE_TIMEOUT_MS), true);

  // Manual retry resets the 150s timer
  nowMs = 8_000_000 + WAKE_TIMEOUT_MS + 1_000;
  const retried = await client.retry(1);
  assert.equal(retried.wakeSucceededAtMs, nowMs);
  assert.equal(isWakeWaitingTimedOut(retried, nowMs), false);

  // Opening a round on-chain clears waiting state
  client.clearNotAwakeFlag(1);
  const cleared = client.getStatus(1);
  assert.equal(cleared.notAwakeYet, false);
  assert.equal(cleared.wakeSucceededAtMs, null);
  assert.equal(isWakeWaitingTimedOut(cleared, nowMs + 500_000), false);
});

test('WorkerWakeClient flags not-awake-yet responses and parses Retry-After headers', async () => {
  assert.equal(parseRetryAfterMs('42'), 42_000);
  assert.equal(parseRetryAfterMs(null), 60_000);
  assert.equal(isNotAwakeResponse({ awake: false }, 1), true);
  assert.equal(isNotAwakeResponse({ status: 'waking' }, 1), true);
  assert.equal(isNotAwakeResponse({ activeAssets: [2] }, 1), true);
  assert.equal(isNotAwakeResponse({ activeAssets: [1, 2] }, 1), false);
  assert.equal(isNotAwakeResponse({ awake: true }, 1), false);

  const client = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    fetchFn: async () => jsonResponse({ awake: false, nextStart: 1200 }),
  });

  const status = await client.wakeOnVisit(1);
  assert.equal(status.notAwakeYet, true);
  assert.equal(status.awake, false);

  client.clearNotAwakeFlag(1);
  assert.equal(client.getStatus(1).notAwakeYet, false);
});
