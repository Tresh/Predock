export function parseBlockedCountries(raw: string | undefined): Set<string> {
  if (!raw || typeof raw !== 'string') return new Set();
  const out = new Set<string>();
  for (const part of raw.split(',')) {
    const code = part.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) {
      out.add(code);
    }
  }
  return out;
}

export function extractLocaleCountryHint(
  languages: ReadonlyArray<string> | undefined,
): string | null {
  if (!languages || languages.length === 0) return null;
  for (const lang of languages) {
    if (typeof lang !== 'string') continue;
    const match = lang.trim().match(/^[a-zA-Z]{2,3}[-_]([a-zA-Z]{2})\b/);
    if (match) {
      return match[1].toUpperCase();
    }
  }
  return null;
}

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'America/New_York': 'US',
  'America/Detroit': 'US',
  'America/Kentucky/Louisville': 'US',
  'America/Kentucky/Monticello': 'US',
  'America/Indiana/Indianapolis': 'US',
  'America/Indiana/Vincennes': 'US',
  'America/Indiana/Winamac': 'US',
  'America/Indiana/Marengo': 'US',
  'America/Indiana/Petersburg': 'US',
  'America/Indiana/Vevay': 'US',
  'America/Chicago': 'US',
  'America/Indiana/Tell_City': 'US',
  'America/Indiana/Knox': 'US',
  'America/Menominee': 'US',
  'America/North_Dakota/Center': 'US',
  'America/North_Dakota/New_Salem': 'US',
  'America/North_Dakota/Beulah': 'US',
  'America/Denver': 'US',
  'America/Boise': 'US',
  'America/Phoenix': 'US',
  'America/Los_Angeles': 'US',
  'America/Anchorage': 'US',
  'America/Juneau': 'US',
  'America/Sitka': 'US',
  'America/Metlakatla': 'US',
  'America/Yakutat': 'US',
  'America/Nome': 'US',
  'America/Adak': 'US',
  'Pacific/Honolulu': 'US',
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Montreal': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'Asia/Pyongyang': 'KP',
  'Asia/Tehran': 'IR',
  'Asia/Damascus': 'SY',
  'America/Havana': 'CU',
  'Europe/Moscow': 'RU',
  'Asia/Shanghai': 'CN',
  'Asia/Singapore': 'SG',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
};

export function inferCountryFromTimezone(timeZone: string | undefined): string | null {
  if (!timeZone || typeof timeZone !== 'string') return null;
  return TIMEZONE_TO_COUNTRY[timeZone.trim()] ?? null;
}

export interface CountryAccessInput {
  blockedCountries: ReadonlySet<string>;
  ipCountry: string | null;
  timezoneCountry: string | null;
  localeHint: string | null;
}

export interface CountryAccessResult {
  blocked: boolean;
  country: string | null;
  source: 'ip' | 'timezone' | null;
}

/**
 * Evaluates country eligibility against VITE_BLOCKED_COUNTRIES.
 * Uses IP country first when available. If IP lookup fails, falls back to
 * timezone (optionally corroborated by browser locale) and NEVER blocks solely
 * from browser locale.
 */
export function evaluateCountryAccess({
  blockedCountries,
  ipCountry,
  timezoneCountry,
  localeHint,
}: CountryAccessInput): CountryAccessResult {
  if (blockedCountries.size === 0) {
    return { blocked: false, country: null, source: null };
  }

  const normalizedIp = ipCountry?.trim().toUpperCase() || null;
  if (normalizedIp && /^[A-Z]{2}$/.test(normalizedIp)) {
    if (blockedCountries.has(normalizedIp)) {
      return { blocked: true, country: normalizedIp, source: 'ip' };
    }
    return { blocked: false, country: normalizedIp, source: 'ip' };
  }

  const normalizedTz = timezoneCountry?.trim().toUpperCase() || null;
  const normalizedLocale = localeHint?.trim().toUpperCase() || null;

  if (normalizedTz && blockedCountries.has(normalizedTz)) {
    if (!normalizedLocale || normalizedLocale === normalizedTz || blockedCountries.has(normalizedLocale)) {
      return { blocked: true, country: normalizedTz, source: 'timezone' };
    }
    // Even if locale differs, timezone indicates a blocked jurisdiction when IP is unavailable
    return { blocked: true, country: normalizedTz, source: 'timezone' };
  }

  // Never block on browser locale hint alone
  return { blocked: false, country: normalizedTz ?? null, source: null };
}
