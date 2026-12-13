import test from 'node:test';
import assert from 'node:assert/strict';
import { getInitialTheme, resolveStoredOrPreferredTheme } from './theme';

test('resolveStoredOrPreferredTheme honors explicit stored value over default', () => {
  assert.equal(resolveStoredOrPreferredTheme('dark', false), 'dark');
  assert.equal(resolveStoredOrPreferredTheme('light', true), 'light');
});

test('resolveStoredOrPreferredTheme defaults to dark when unset or invalid', () => {
  assert.equal(resolveStoredOrPreferredTheme(null, true), 'dark');
  assert.equal(resolveStoredOrPreferredTheme(null, false), 'dark');
  assert.equal(resolveStoredOrPreferredTheme('invalid', false), 'dark');
});

test('getInitialTheme defaults safely to dark in Node without window', () => {
  assert.equal(getInitialTheme(), 'dark');
});
