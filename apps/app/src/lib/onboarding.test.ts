import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAutoOpenTour, shouldShowInitialOnboarding } from './onboarding';

test('shouldShowInitialOnboarding avoids flashing or replaying onboarding on refresh', () => {
  // While Privy auth is still hydrating, do not show onboarding
  assert.equal(
    shouldShowInitialOnboarding({
      autostart: false,
      onboardingCompleted: false,
      authenticated: false,
      authReady: false,
    }),
    false,
  );

  // Authenticated users never get onboarding on refresh
  assert.equal(
    shouldShowInitialOnboarding({
      autostart: false,
      onboardingCompleted: false,
      authenticated: true,
      authReady: true,
    }),
    false,
  );

  // Returning unauthenticated user who already completed/skipped onboarding
  assert.equal(
    shouldShowInitialOnboarding({
      autostart: false,
      onboardingCompleted: true,
      authenticated: false,
      authReady: true,
    }),
    false,
  );

  // Brand new user on first load
  assert.equal(
    shouldShowInitialOnboarding({
      autostart: false,
      onboardingCompleted: false,
      authenticated: false,
      authReady: true,
    }),
    true,
  );

  // ?autostart=1 bypasses onboarding
  assert.equal(
    shouldShowInitialOnboarding({
      autostart: true,
      onboardingCompleted: false,
      authenticated: false,
      authReady: true,
    }),
    false,
  );
});

test('shouldAutoOpenTour triggers only once for first-time authenticated users', () => {
  assert.equal(
    shouldAutoOpenTour({
      authenticated: true,
      wasAuthenticated: false,
      tourCompleted: false,
      alreadyPromptedThisSession: false,
    }),
    true,
  );

  assert.equal(
    shouldAutoOpenTour({
      authenticated: true,
      wasAuthenticated: false,
      tourCompleted: true,
      alreadyPromptedThisSession: false,
    }),
    false,
  );

  assert.equal(
    shouldAutoOpenTour({
      authenticated: true,
      wasAuthenticated: false,
      tourCompleted: false,
      alreadyPromptedThisSession: true,
    }),
    false,
  );

  assert.equal(
    shouldAutoOpenTour({
      authenticated: true,
      wasAuthenticated: true,
      tourCompleted: false,
      alreadyPromptedThisSession: false,
    }),
    false,
  );
});
