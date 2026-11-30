export const ONBOARDING_DONE_KEY = 'predock_onboarding_done';

export function isOnboardingCompleted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function shouldShowInitialOnboarding(params: {
  autostart: boolean;
  onboardingCompleted: boolean;
  authenticated: boolean;
  authReady: boolean;
}): boolean {
  if (params.autostart) return false;
  if (params.authenticated) return false;
  if (!params.authReady) return false;
  return !params.onboardingCompleted;
}
