import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getInitialTheme,
  resolveEffectiveTheme,
  resolveStoredOrPreferredTheme,
  resolveThemePreference,
} from './theme';

test('resolveThemePreference defaults to system when unset or invalid', () => {
  assert.equal(resolveThemePreference(null), 'system');
  assert.equal(resolveThemePreference(undefined), 'system');
  assert.equal(resolveThemePreference('invalid'), 'system');
  assert.equal(resolveThemePreference('system'), 'system');
  assert.equal(resolveThemePreference('light'), 'light');
  assert.equal(resolveThemePreference('dark'), 'dark');
});

test('resolveStoredOrPreferredTheme follows system preference when unset', () => {
  assert.equal(resolveStoredOrPreferredTheme(null, true), 'dark');
  assert.equal(resolveStoredOrPreferredTheme(null, false), 'light');
  assert.equal(resolveStoredOrPreferredTheme('system', true), 'dark');
  assert.equal(resolveStoredOrPreferredTheme('system', false), 'light');
  assert.equal(resolveStoredOrPreferredTheme('dark', false), 'dark');
  assert.equal(resolveStoredOrPreferredTheme('light', true), 'light');
});

test('resolveEffectiveTheme computes light or dark from preference and OS state', () => {
  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
});

test('getInitialTheme defaults safely to system in Node without window', () => {
  assert.equal(getInitialTheme(), 'system');
});
