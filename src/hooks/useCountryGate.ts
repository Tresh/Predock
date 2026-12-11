import { useEffect, useMemo, useState } from 'react';
import {
  evaluateCountryAccess,
  extractLocaleCountryHint,
  inferCountryFromTimezone,
  parseBlockedCountries,
} from '../lib/geoBlock';

const rawBlockedCountries =
  typeof import.meta !== 'undefined'
    ? (
        (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_BLOCKED_COUNTRIES ?? ''
      )
    : '';

async function fetchIpCountryCode(signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch('https://api.country.is/', { signal });
    if (res.ok) {
      const data = (await res.json()) as { country?: unknown };
      if (typeof data?.country === 'string' && /^[A-Za-z]{2}$/.test(data.country.trim())) {
        return data.country.trim().toUpperCase();
      }
    }
  } catch {
    // Try secondary geo provider
  }

  try {
    const res = await fetch('https://ipapi.co/country/', { signal });
    if (res.ok) {
      const text = (await res.text()).trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(text)) {
        return text;
      }
    }
  } catch {
    // Non-blocking fallback
  }

  return null;
}

export function useCountryGate(): { checking: boolean; blocked: boolean } {
  const blockedCountries = useMemo(
    () => parseBlockedCountries(rawBlockedCountries),
    [],
  );

  const [checking, setChecking] = useState<boolean>(() => blockedCountries.size > 0);
  const [blocked, setBlocked] = useState<boolean>(false);

  useEffect(() => {
    if (blockedCountries.size === 0) {
      setChecking(false);
      setBlocked(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 2800);

    const localeHint = extractLocaleCountryHint(
      typeof navigator !== 'undefined'
        ? navigator.languages?.length
          ? navigator.languages
          : navigator.language
            ? [navigator.language]
            : []
        : [],
    );

    const timeZone =
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : undefined;
    const timezoneCountry = inferCountryFromTimezone(timeZone);

    void fetchIpCountryCode(controller.signal).then((ipCountry) => {
      if (cancelled) return;
      const decision = evaluateCountryAccess({
        blockedCountries,
        ipCountry,
        timezoneCountry,
        localeHint,
      });
      setBlocked(decision.blocked);
      setChecking(false);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [blockedCountries]);

  return { checking, blocked };
}
