import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WorkerWakeClient,
  isNotAwakeResponse,
  parseRetryAfterMs,
} from './workerWake';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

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

test('WorkerWakeClient handles 429 by waiting Retry-After and then stopping without retrying', async () => {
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
  assert.equal(statusAfter429.notAwakeYet, true);

  // Additional visit wake for another asset still blocked if within cooldown
  const client2Calls: string[] = [];
  let t = 5_000_000;
  const client2 = new WorkerWakeClient({
    workerUrl: 'https://worker.example.com',
    nowFn: () => t,
    sleepFn: async (ms) => {
      void ms;
    },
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
