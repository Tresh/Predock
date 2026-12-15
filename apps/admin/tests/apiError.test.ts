import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminApiError,
  apiRequest,
  extractErrorMessage,
  formatSignInError,
  formatUiError,
} from '../src/lib/api';

test('extractErrorMessage avoids [object Object] for nested objects and malformed errors', () => {
  assert.equal(
    extractErrorMessage({ error: { message: 'Database unavailable' } }, 'Sign-in failed. Try again.'),
    'Database unavailable',
  );
  assert.equal(
    extractErrorMessage({ error: { code: 500 } }, 'Sign-in failed. Try again.'),
    'Sign-in failed. Try again.',
  );
  assert.equal(
    extractErrorMessage(new Error('[object Object]'), 'Sign-in failed. Try again.'),
    'Sign-in failed. Try again.',
  );
  assert.equal(extractErrorMessage({}, 'Sign-in failed. Try again.'), 'Sign-in failed. Try again.');
});

test('apiRequest + formatSignInError handles 500 server error cleanly, omits unknown requestId, and logs status/path', async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  const loggedCalls: unknown[][] = [];

  console.error = (...args: unknown[]) => {
    loggedCalls.push(args);
  };
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { code: 'FUNCTION_INVOCATION_FAILED' } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  try {
    let caught: unknown;
    try {
      await apiRequest('/api/auth/nonce', {
        method: 'POST',
        body: { address: '0x0000000000000000000000000000000000000001', purpose: 'signin' },
      });
    } catch (err) {
      caught = err;
    }

    assert.ok(caught instanceof AdminApiError);
    const formatted = formatSignInError(caught);
    assert.equal(
      formatted.message,
      'Sign-in is unavailable right now. Check the server configuration.',
    );
    assert.equal(formatted.requestId, undefined);
    assert.equal(formatted.isLockout, false);

    const serverLog = loggedCalls.find((c) => c[0] === '[admin-signin] server error');
    assert.ok(serverLog, 'Expected [admin-signin] server error log');
    const logMeta = serverLog[1] as { status: number; path: string };
    assert.equal(logMeta.status, 500);
    assert.equal(logMeta.path, '/api/auth/nonce');
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test('formatSignInError handles 429 lockout, explicit requestId, and [object Object] fallback', () => {
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const locked = formatSignInError(
      new AdminApiError('Too many failed attempts. Locked for 15 minutes.', 429, {
        path: '/api/auth/verify',
        requestId: 'req-abc-123',
      }),
    );
    assert.equal(locked.isLockout, true);
    assert.equal(locked.requestId, 'req-abc-123');

    const badObj = formatSignInError(
      new AdminApiError('[object Object]', 400, {
        path: '/api/auth/verify',
        requestId: 'unknown',
      }),
    );
    assert.equal(badObj.message, 'Sign-in failed. Try again.');
    assert.equal(badObj.requestId, undefined);

    const uiErr = formatUiError(new Error('[object Object]'), 'Unable to load overview');
    assert.equal(uiErr.message, 'Unable to load overview');
    assert.equal(uiErr.requestId, undefined);
  } finally {
    console.error = originalConsoleError;
  }
});
