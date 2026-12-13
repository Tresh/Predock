import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getInitialChartDisplayMetric,
  resolveChartDisplayMetric,
} from './chartPreferences';

test('resolveChartDisplayMetric defaults to both and honors valid values', () => {
  assert.equal(resolveChartDisplayMetric(null), 'both');
  assert.equal(resolveChartDisplayMetric('invalid'), 'both');
  assert.equal(resolveChartDisplayMetric('price'), 'price');
  assert.equal(resolveChartDisplayMetric('mcap'), 'mcap');
  assert.equal(resolveChartDisplayMetric('both'), 'both');
});

test('getInitialChartDisplayMetric returns both safely without window', () => {
  assert.equal(getInitialChartDisplayMetric(), 'both');
});
