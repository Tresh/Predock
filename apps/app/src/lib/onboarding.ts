export const ONBOARDING_DONE_KEY = 'predock_onboarding_done';
export const TOUR_DONE_KEY = 'predock_tour_done';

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

export function isTourCompleted(address?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(TOUR_DONE_KEY) === '1') {
      return true;
    }
    if (address) {
      const legacyKey = `predock_tour_done_${address.toLowerCase()}`;
      if (window.localStorage.getItem(legacyKey) === '1') {
        return true;
      }
    }
    return window.localStorage.getItem('predock_tour_done_user') === '1';
  } catch {
    return false;
  }
}

export function markTourCompleted(address?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUR_DONE_KEY, '1');
    if (address) {
      window.localStorage.setItem(`predock_tour_done_${address.toLowerCase()}`, '1');
    }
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

export function shouldAutoOpenTour(params: {
  authenticated: boolean;
  wasAuthenticated: boolean;
  tourCompleted: boolean;
  alreadyPromptedThisSession: boolean;
}): boolean {
  if (!params.authenticated || params.wasAuthenticated) return false;
  if (params.tourCompleted || params.alreadyPromptedThisSession) return false;
  return true;
}
