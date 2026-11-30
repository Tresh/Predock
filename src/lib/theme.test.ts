import test from 'node:test';
import assert from 'node:assert/strict';
import { getInitialTheme, resolveStoredOrPreferredTheme } from './theme';

test('resolveStoredOrPreferredTheme honors explicit stored value over system preference', () => {
  assert.equal(resolveStoredOrPreferredTheme('dark', false), 'dark');
  assert.equal(resolveStoredOrPreferredTheme('light', true), 'light');
});

test('resolveStoredOrPreferredTheme falls back to system preference when unset or invalid', () => {
  assert.equal(resolveStoredOrPreferredTheme(null, true), 'dark');
  assert.equal(resolveStoredOrPreferredTheme(null, false), 'light');
  assert.equal(resolveStoredOrPreferredTheme('invalid', true), 'dark');
});

test('getInitialTheme defaults safely to light in Node without window', () => {
  assert.equal(getInitialTheme(), 'light');
});
