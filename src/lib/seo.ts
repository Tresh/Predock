import {
  APP_SITE_ORIGIN,
  PRIMARY_SITE_ORIGIN,
  isAppSubdomain,
  isLandingDomain,
  type RouteMode,
} from './domainRouting';

function setMetaTag(selector: string, attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

export function applyDomainSeo(mode: RouteMode, hostname: string) {
  if (typeof document === 'undefined') return;

  const isApp = mode === 'app' || isAppSubdomain(hostname);
  const title = isApp
    ? 'PREDOCK App | Live 60s Rounds on Base'
    : 'PREDOCK | 24/7 Prediction Market on Base';
  const description = isApp
    ? 'Trade live 60s UP or DOWN prediction rounds on Base mainnet with capped USDC stakes and instant on-chain claims.'
    : 'Predict UP or DOWN in fast 60s rounds on Base. Live 24/7 markets, capped USDC stakes, on-chain settlement, and instant claims.';

  const canonicalUrl = isApp
    ? `${APP_SITE_ORIGIN}/`
    : isLandingDomain(hostname)
      ? `${PRIMARY_SITE_ORIGIN}/`
      : `${PRIMARY_SITE_ORIGIN}/`;

  document.title = title;
  setCanonicalLink(canonicalUrl);
  setMetaTag('meta[name="description"]', 'name', 'description', description);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
  setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);
  setMetaTag('meta[name="twitter:url"]', 'name', 'twitter:url', canonicalUrl);
}
