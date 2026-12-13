import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getInitialChartDisplayMetric,
  getInitialChartTimeframe,
  getInitialChartVisualMode,
  resolveChartDisplayMetric,
  resolveChartTimeframe,
  resolveChartVisualMode,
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

test('resolveChartTimeframe and resolveChartVisualMode honor valid values with safe defaults', () => {
  assert.equal(resolveChartTimeframe(null), 'live');
  assert.equal(resolveChartTimeframe('bad'), 'live');
  assert.equal(resolveChartTimeframe('15m'), '15m');
  assert.equal(resolveChartTimeframe('1h'), '1h');
  assert.equal(getInitialChartTimeframe(), 'live');

  assert.equal(resolveChartVisualMode(undefined), 'line');
  assert.equal(resolveChartVisualMode('other'), 'line');
  assert.equal(resolveChartVisualMode('candles'), 'candles');
  assert.equal(getInitialChartVisualMode(), 'line');
});
