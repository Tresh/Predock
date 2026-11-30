import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePoolPriceWindow,
  buildCandlesGeometry,
  buildSparklineGeometry,
  CHART_REFRESH_INTERVAL_MS,
  CURRENT_WINDOW_CANDLES,
  formatShortSignedUsd,
  formatUsdChange,
  formatUsdPrice,
  GECKOTERMINAL_NVDAC_OHLCV_URL,
  parseGeckoTerminalOhlcv,
  summarizePoolPriceWindow,
} from './poolChart';

test('GeckoTerminal endpoint and 30s refresh interval match requirements', () => {
  assert.equal(
    GECKOTERMINAL_NVDAC_OHLCV_URL,
    'https://api.geckoterminal.com/api/v2/networks/base/pools/0x853f5f1b92b16714fe6cda67caad0856b83c7ab9/ohlcv/minute?aggregate=1&limit=100',
  );
  assert.equal(CHART_REFRESH_INTERVAL_MS >= 30_000, true);
});

test('parseGeckoTerminalOhlcv sorts ascending, preserves OHLC, and respects maxPoints', () => {
  const ohlcv_list = Array.from({ length: 30 }, (_, i) => {
    // Newest first like GeckoTerminal API
    const ts = 1_796_000_000 + (29 - i) * 60;
    const close = 150 + (29 - i) * 0.1;
    return [ts, close - 0.05, close + 0.05, close - 0.1, close, 10];
  });

  const points = parseGeckoTerminalOhlcv({ data: { attributes: { ohlcv_list } } });
  assert.equal(points.length, CURRENT_WINDOW_CANDLES);
  assert.equal(points[0].timestamp < points[points.length - 1].timestamp, true);
  assert.equal(points[points.length - 1].close, 152.9);
  assert.equal(Math.abs((points[points.length - 1].high ?? 0) - 152.95) < 1e-9, true);
  assert.equal(Math.abs((points[points.length - 1].low ?? 0) - 152.8) < 1e-9, true);

  const all30 = parseGeckoTerminalOhlcv({ data: { attributes: { ohlcv_list } } }, 60);
  assert.equal(all30.length, 30);

  assert.deepEqual(parseGeckoTerminalOhlcv(null), []);
  assert.deepEqual(parseGeckoTerminalOhlcv({ data: { attributes: { ohlcv_list: [] } } }), []);
});

test('summarizePoolPriceWindow computes direction and window change accurately', () => {
  assert.equal(summarizePoolPriceWindow([]), null);

  const up = summarizePoolPriceWindow([
    { timestamp: 100, close: 150 },
    { timestamp: 160, close: 151.5 },
  ]);
  assert.equal(up?.latestPrice, 151.5);
  assert.equal(up?.direction, 'up');
  assert.equal(formatUsdPrice(up!.latestPrice), '$151.50');
  assert.equal(formatUsdChange(up!.changeUsd, up!.changePct), '+$1.50 (+1.00%)');

  const down = summarizePoolPriceWindow([
    { timestamp: 100, close: 100 },
    { timestamp: 160, close: 98 },
  ]);
  assert.equal(down?.direction, 'down');
  assert.equal(formatUsdChange(down!.changeUsd, down!.changePct), '-$2.00 (-2.00%)');
});

test('analyzePoolPriceWindow computes high/low, average, 5m momentum, and signal', () => {
  assert.equal(analyzePoolPriceWindow([]), null);

  const bullPoints = [
    { timestamp: 60, open: 148, high: 149, low: 147.5, close: 148.5 },
    { timestamp: 120, open: 148.5, high: 149.2, low: 148.3, close: 149 },
    { timestamp: 180, open: 149, high: 150, low: 148.8, close: 149.6 },
    { timestamp: 240, open: 149.6, high: 150.5, low: 149.4, close: 150.2 },
    { timestamp: 300, open: 150.2, high: 151, low: 150, close: 150.8 },
    { timestamp: 360, open: 150.8, high: 151.5, low: 150.6, close: 151.2 },
  ];
  const bull = analyzePoolPriceWindow(bullPoints);
  assert.ok(bull);
  assert.equal(bull.high, 151.5);
  assert.equal(bull.low, 147.5);
  assert.equal(bull.signal, 'Bullish');
  assert.equal(formatShortSignedUsd(bull.change5mUsd), '+$2.70');
  assert.equal(bull.rangePositionPct > 80, true);
});

test('buildSparklineGeometry and buildCandlesGeometry generate valid non-NaN SVG geometry', () => {
  assert.equal(buildSparklineGeometry([], 300, 80), null);
  assert.equal(buildCandlesGeometry([], 300, 80), null);

  const flat = buildSparklineGeometry(
    [
      { timestamp: 1, close: 150 },
      { timestamp: 2, close: 150 },
    ],
    300,
    80,
  );
  assert.ok(flat);
  assert.equal(flat.linePath.includes('NaN'), false);
  assert.equal(flat.smaPath.includes('NaN'), false);
  assert.equal(flat.lastY, 40);

  const sloped = buildSparklineGeometry(
    [
      { timestamp: 1, close: 150 },
      { timestamp: 2, close: 152 },
    ],
    300,
    80,
  );
  assert.ok(sloped);
  assert.equal(sloped.linePath.startsWith('M '), true);
  assert.equal(sloped.areaPath.endsWith(' Z'), true);

  const candles = buildCandlesGeometry(
    [
      { timestamp: 1, open: 149, high: 151, low: 148.5, close: 150.5 },
      { timestamp: 2, open: 150.5, high: 151, low: 149.2, close: 149.5 },
    ],
    300,
    120,
  );
  assert.ok(candles);
  assert.equal(candles.bars.length, 2);
  assert.equal(candles.bars[0].isUp, true);
  assert.equal(candles.bars[1].isUp, false);
});
