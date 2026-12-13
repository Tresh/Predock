import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateCountryAccess,
  extractLocaleCountryHint,
  inferCountryFromTimezone,
  parseBlockedCountries,
} from './geoBlock';

test('parseBlockedCountries parses comma-separated codes cleanly', () => {
  const set = parseBlockedCountries('us, GB , ca, invalid, KP');
  assert.deepEqual(Array.from(set).sort(), ['CA', 'GB', 'KP', 'US']);
  assert.equal(parseBlockedCountries('').size, 0);
  assert.equal(parseBlockedCountries(undefined).size, 0);
});

test('extractLocaleCountryHint and inferCountryFromTimezone extract hints accurately', () => {
  assert.equal(extractLocaleCountryHint(['en-US', 'fr']), 'US');
  assert.equal(extractLocaleCountryHint(['en']), null);
  assert.equal(inferCountryFromTimezone('America/New_York'), 'US');
  assert.equal(inferCountryFromTimezone('Europe/Berlin'), null);
});

test('evaluateCountryAccess relies on IP check over locale hint and never blocks on locale alone', () => {
  const blocked = parseBlockedCountries('US,KP');

  // IP matches blocked country -> blocked
  assert.equal(
    evaluateCountryAccess({
      blockedCountries: blocked,
      ipCountry: 'US',
      timezoneCountry: null,
      localeHint: 'en-GB',
    }).blocked,
    true,
  );

  // User has en-US browser locale but IP is in DE -> allowed
  assert.equal(
    evaluateCountryAccess({
      blockedCountries: blocked,
      ipCountry: 'DE',
      timezoneCountry: 'US',
      localeHint: 'US',
    }).blocked,
    false,
  );

  // IP unavailable and only browser locale is US (no timezone match) -> NOT blocked
  assert.equal(
    evaluateCountryAccess({
      blockedCountries: blocked,
      ipCountry: null,
      timezoneCountry: null,
      localeHint: 'US',
    }).blocked,
    false,
  );

  // IP unavailable and timezone indicates US -> blocked
  assert.equal(
    evaluateCountryAccess({
      blockedCountries: blocked,
      ipCountry: null,
      timezoneCountry: 'US',
      localeHint: 'US',
    }).blocked,
    true,
  );
});
