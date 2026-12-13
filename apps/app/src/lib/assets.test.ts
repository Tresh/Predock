import test from 'node:test';
import assert from 'node:assert/strict';
import { findAssetById, parseAssetsConfig } from './assets';

test('parseAssetsConfig parses valid VITE_ASSETS JSON arrays cleanly', () => {
  const raw = JSON.stringify([
    {
      id: 1,
      ticker: 'NVDAc',
      name: 'NVIDIA',
      pool: '0x853f5f1b92b16714fe6cda67caad0856b83c7ab9',
    },
    {
      id: 2,
      ticker: 'TSLAc',
      name: 'Tesla',
      pool: '0x1111111111111111111111111111111111111111',
    },
  ]);

  const assets = parseAssetsConfig(raw);
  assert.equal(assets.length, 2);
  assert.deepEqual(assets[0], {
    id: 1,
    ticker: 'NVDAc',
    name: 'NVIDIA',
    pool: '0x853f5f1b92b16714fe6cda67caad0856b83c7ab9',
  });
  assert.equal(findAssetById(assets, 2)?.ticker, 'TSLAc');
  assert.equal(findAssetById(assets, 99), undefined);
});

test('parseAssetsConfig returns empty array for missing, invalid, or malformed entries', () => {
  assert.deepEqual(parseAssetsConfig(undefined), []);
  assert.deepEqual(parseAssetsConfig(''), []);
  assert.deepEqual(parseAssetsConfig('{not-json'), []);
  assert.deepEqual(parseAssetsConfig('{"id":1}'), []);

  const mixed = JSON.stringify([
    { id: 0, ticker: 'BAD', name: 'Bad ID', pool: '0x1111111111111111111111111111111111111111' },
    { id: 3, ticker: '', name: 'Empty Ticker', pool: '0x1111111111111111111111111111111111111111' },
    { id: 4, ticker: 'GOOD', name: 'Good Asset', pool: 'not-an-address' },
    { id: 5, ticker: 'AAPLc', name: '', pool: '0x2222222222222222222222222222222222222222' },
    { id: 5, ticker: 'DUP', name: 'Duplicate', pool: '0x3333333333333333333333333333333333333333' },
  ]);

  const parsed = parseAssetsConfig(mixed);
  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0], {
    id: 5,
    ticker: 'AAPLc',
    name: 'AAPLc',
    pool: '0x2222222222222222222222222222222222222222',
  });
});
