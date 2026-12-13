export type RouteMode = 'landing' | 'app';

export const PRIMARY_SITE_ORIGIN = 'https://predock.xyz';
export const WWW_SITE_ORIGIN = 'https://www.predock.xyz';
export const APP_SITE_ORIGIN = 'https://app.predock.xyz';

const LANDING_HOSTS = new Set(['predock.xyz', 'www.predock.xyz']);

export function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/:\d+$/, '');
}

export function isAppSubdomain(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  return host === 'app.predock.xyz' || host.startsWith('app.');
}

export function isLandingDomain(hostname: string): boolean {
  return LANDING_HOSTS.has(normalizeHostname(hostname));
}

export function resolveRouteMode(input: {
  hostname: string;
  pathname: string;
  search?: string;
}): RouteMode {
  const host = normalizeHostname(input.hostname);
  const path = (input.pathname || '/').toLowerCase();
  const params = new URLSearchParams(input.search || '');

  if (isAppSubdomain(host)) {
    return 'app';
  }

  if (
    params.get('app') === '1' ||
    params.get('autostart') === '1' ||
    path === '/app' ||
    path.startsWith('/app/')
  ) {
    return 'app';
  }

  return 'landing';
}

export function getAppEntryUrl(hostname: string): { href: string; external: boolean } {
  const host = normalizeHostname(hostname);
  if (isLandingDomain(host)) {
    return { href: `${APP_SITE_ORIGIN}/`, external: true };
  }
  return { href: '/app', external: false };
}

export function getLandingEntryUrl(hostname: string): { href: string; external: boolean } {
  const host = normalizeHostname(hostname);
  if (isAppSubdomain(host)) {
    return { href: `${PRIMARY_SITE_ORIGIN}/`, external: true };
  }
  return { href: '/', external: false };
}
