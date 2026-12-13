import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAppEntryUrl,
  getLandingEntryUrl,
  isAppSubdomain,
  isLandingDomain,
  resolveRouteMode,
} from './domainRouting';

test('resolveRouteMode routes predock.xyz and www.predock.xyz to landing and app.predock.xyz to app', () => {
  assert.equal(
    resolveRouteMode({ hostname: 'predock.xyz', pathname: '/', search: '' }),
    'landing',
  );
  assert.equal(
    resolveRouteMode({ hostname: 'www.predock.xyz', pathname: '/', search: '' }),
    'landing',
  );
  assert.equal(
    resolveRouteMode({ hostname: 'app.predock.xyz', pathname: '/', search: '' }),
    'app',
  );
  assert.equal(
    resolveRouteMode({ hostname: 'app.predock.xyz', pathname: '/history', search: '' }),
    'app',
  );
});

test('resolveRouteMode handles preview and localhost /app or ?app=1 routes cleanly', () => {
  assert.equal(
    resolveRouteMode({ hostname: 'localhost', pathname: '/', search: '' }),
    'landing',
  );
  assert.equal(
    resolveRouteMode({ hostname: 'localhost', pathname: '/app', search: '' }),
    'app',
  );
  assert.equal(
    resolveRouteMode({ hostname: 'localhost', pathname: '/', search: '?app=1' }),
    'app',
  );
  assert.equal(
    resolveRouteMode({ hostname: 'ais-dev-example.run.app', pathname: '/', search: '?autostart=1' }),
    'app',
  );
});

test('getAppEntryUrl and getLandingEntryUrl point across subdomains in production and same-origin locally', () => {
  assert.deepEqual(getAppEntryUrl('predock.xyz'), {
    href: 'https://app.predock.xyz/',
    external: true,
  });
  assert.deepEqual(getAppEntryUrl('www.predock.xyz'), {
    href: 'https://app.predock.xyz/',
    external: true,
  });
  assert.deepEqual(getAppEntryUrl('localhost'), {
    href: '/app',
    external: false,
  });

  assert.deepEqual(getLandingEntryUrl('app.predock.xyz'), {
    href: 'https://predock.xyz/',
    external: true,
  });
  assert.deepEqual(getLandingEntryUrl('localhost'), {
    href: '/',
    external: false,
  });

  assert.equal(isLandingDomain('WWW.PREDOCK.XYZ'), true);
  assert.equal(isAppSubdomain('app.predock.xyz'), true);
});
