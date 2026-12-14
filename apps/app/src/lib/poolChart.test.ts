import test from 'node:test';
import assert from 'node:assert/strict';
import { Side } from './constants';
import {
  aggregateTicksToSecondsBuckets,
  analyzePoolPriceWindow,
  buildCandlesGeometry,
  buildSparklineGeometry,
  CHART_REFRESH_INTERVAL_MS,
  computeEntryMarkerRenderInfo,
  computeLiveMarketCapUsd,
  computeLiveMomentum,
  CURRENT_WINDOW_CANDLES,
  decodeAerodromeSlot0Price,
  formatCandleTime,
  formatCompactUsd,
  formatPctChange,
  formatShortSignedUsd,
  formatUsdChange,
  formatUsdPrice,
  getFullChartWebUrl,
  getGeckoTerminalOhlcvUrl,
  getGeckoTerminalTradesUrl,
  parseDexScreenerPairStats,
  parseGeckoTerminalOhlcv,
  parseGeckoTerminalPoolStats,
  parseGeckoTerminalTokenStats,
  parseGeckoTerminalTrades,
  seedSecondTicksFromData,
  selectChartSeriesForTimeframe,
  summarizePoolPriceWindow,
} from './poolChart';

test('GeckoTerminal endpoint builders and 30s refresh interval match requirements', () => {
  const samplePool = '0x853f5f1b92b16714fe6cda67caad0856b83c7ab9';
  assert.equal(
    getGeckoTerminalOhlcvUrl(samplePool),
    `https://api.geckoterminal.com/api/v2/networks/base/pools/${samplePool}/ohlcv/minute?aggregate=1&limit=100`,
  );
  assert.equal(
    getGeckoTerminalTradesUrl(samplePool),
    `https://api.geckoterminal.com/api/v2/networks/base/pools/${samplePool}/trades`,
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
    4,
    8,
    [149],
  );
  assert.ok(sloped);
  assert.equal(sloped.minPrice, 149);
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

test('decodeAerodromeSlot0Price converts Base pool sqrtPriceX96 to USD price for either token order', () => {
  const sampleSlot0 =
    '0x0000000000000000000000000000000000000000cf9cde66ef21f00f00a8e4ea0000000000000000000000000000000000000000000000000000000000000000';
  const price = decodeAerodromeSlot0Price(sampleSlot0, 1);
  assert.ok(price !== null);
  assert.equal(Math.abs(price - 152.04488) < 0.01, true);
  assert.equal(decodeAerodromeSlot0Price('0x1234'), null);

  // When token0 is an 8-decimal asset and token1 is USDC (6 decimals), price = 250 -> rawRatio = 2.5 -> sqrt = sqrt(2.5) * 2^96
  const sqrtBigInt = BigInt(Math.round(Math.sqrt(2.5) * 2 ** 96));
  const word0 = sqrtBigInt.toString(16).padStart(64, '0');
  const reversedPrice = decodeAerodromeSlot0Price(`0x${word0}`, 1, {
    usdcIsToken0: false,
    tokenDecimals: 8,
    tokenAddress: null,
  });
  assert.ok(reversedPrice !== null);
  assert.equal(Math.abs(reversedPrice - 250) < 0.01, true);
});

test('parseGeckoTerminalTrades, seedSecondTicksFromData, aggregateTicksToSecondsBuckets, and computeLiveMomentum work accurately', () => {
  const trades = parseGeckoTerminalTrades({
    data: [
      {
        attributes: {
          block_timestamp: '2026-11-30T21:22:09Z',
          kind: 'buy',
          from_token_address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
          to_token_address: '0xb20000000000000000000078ee7ce2fe4908108c',
          price_from_in_usd: '1.0',
          price_to_in_usd: '152.10',
          volume_in_usd: '12.5',
        },
      },
      {
        attributes: {
          block_timestamp: '2026-11-30T21:22:02Z',
          kind: 'sell',
          from_token_address: '0xb20000000000000000000078ee7ce2fe4908108c',
          to_token_address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
          price_from_in_usd: '151.80',
          price_to_in_usd: '1.0',
          volume_in_usd: '8.2',
        },
      },
    ],
  });
  assert.equal(trades.length, 2);
  assert.equal(trades[0].side, 'sell');
  assert.equal(trades[0].price, 151.8);
  assert.equal(trades[1].side, 'buy');
  assert.equal(trades[1].price, 152.1);

  const nowSec = Math.floor(Date.parse('2026-11-30T21:22:15Z') / 1000);
  const ticks = seedSecondTicksFromData(
    [{ timestamp: nowSec - 60, open: 151.5, high: 152, low: 151.4, close: 151.7 }],
    trades,
    152.25,
    nowSec,
    30,
  );
  assert.equal(ticks.length, 30);
  assert.equal(ticks[ticks.length - 1].close, 152.25);
  assert.equal(ticks[ticks.length - 1].timestamp, nowSec);

  const buckets10s = aggregateTicksToSecondsBuckets(ticks, 10, 10);
  assert.equal(buckets10s.length >= 3, true);
  assert.equal(buckets10s[buckets10s.length - 1].close, 152.25);

  const momentum = computeLiveMomentum([
    { timestamp: 1, close: 150 },
    { timestamp: 2, close: 150.2 },
    { timestamp: 3, close: 150.2 },
    { timestamp: 4, close: 150.5 },
    { timestamp: 5, close: 150.9 },
  ]);
  assert.equal(momentum.tickDirection, 'up');
  assert.equal(momentum.streakSide, 'up');
  assert.equal(momentum.streakCount, 3);
});

test('computeEntryMarkerRenderInfo computes entry dot coordinates and live profit accurately', () => {
  const pts = [
    { timestamp: 1000, close: 150 },
    { timestamp: 1010, close: 151 },
    { timestamp: 1020, close: 152 },
  ];
  const info = computeEntryMarkerRenderInfo(
    {
      roundId: '42',
      side: Side.Up,
      stakeUsdc: 10,
      estimatedPayoutUsdc: 19.2,
      entryTimestampSec: 1010,
      entryPrice: 151,
      lockTimeSec: 1018,
    },
    152,
    pts,
    360,
    136,
    150,
    152,
    6,
    12,
  );
  assert.ok(info);
  assert.equal(info.isBeforeWindow, false);
  assert.equal(info.isWinning, true);
  assert.equal(info.priceDiffUsd, 1);
  assert.equal(Math.abs(info.projectedNetProfitUsdc - 9.2) < 1e-6, true);
  assert.equal(info.entryX, 180);
  assert.equal(info.entryY, 68);
  assert.ok(info.lockX !== null && info.lockX > info.entryX);

  // If bet was placed before visible window, pin to left edge and track losing state for DOWN
  const before = computeEntryMarkerRenderInfo(
    {
      roundId: '42',
      side: Side.Down,
      stakeUsdc: 10,
      estimatedPayoutUsdc: 19.2,
      entryTimestampSec: 950,
      entryPrice: 151,
    },
    152,
    pts,
    360,
    136,
    150,
    152,
    6,
    12,
  );
  assert.ok(before);
  assert.equal(before.isBeforeWindow, true);
  assert.equal(before.entryX, 6);
  assert.equal(before.isWinning, false);
  assert.equal(before.projectedNetProfitUsdc, -10);
  assert.equal(formatCandleTime(1000, true).split(':').length, 3);
});

test('market cap parsers skip USDC, scale live mcap, and format compact USD values', () => {
  const pool = '0xd0b53d9277642d899df5c87a3966a349a798f224';
  assert.equal(getFullChartWebUrl(pool), `https://dexscreener.com/base/${pool}`);

  assert.equal(
    parseGeckoTerminalTokenStats(
      {
        data: {
          attributes: {
            address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
            market_cap_usd: '69800000000',
          },
        },
      },
      pool,
    ),
    null,
  );

  const tokenStats = parseGeckoTerminalTokenStats(
    {
      data: {
        attributes: {
          address: '0x4200000000000000000000000000000000000006',
          market_cap_usd: '420000000',
          fdv_usd: '422000000',
          price_usd: '1500',
          normalized_total_supply: '280000',
        },
      },
    },
    pool,
  );
  assert.ok(tokenStats);
  assert.equal(tokenStats.marketCapUsd, 420_000_000);
  const scaledCap = computeLiveMarketCapUsd(1650, tokenStats);
  assert.ok(scaledCap !== null && Math.abs(scaledCap - 462_000_000) < 1e-3);

  const poolStats = parseGeckoTerminalPoolStats(
    {
      included: [
        {
          type: 'token',
          attributes: {
            address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
            market_cap_usd: '70000000000',
          },
        },
        {
          type: 'token',
          attributes: {
            address: '0x1111111111111111111111111111111111111111',
            fdv_usd: '12500000',
            price_usd: '10',
          },
        },
      ],
    },
    pool,
  );
  assert.ok(poolStats);
  assert.equal(poolStats.fdvUsd, 12_500_000);

  const dexStats = parseDexScreenerPairStats(
    {
      pairs: [
        {
          url: `https://dexscreener.com/base/${pool}`,
          baseToken: { address: '0x4200000000000000000000000000000000000006' },
          marketCap: 422_500_000,
          fdv: 422_500_000,
          priceUsd: '1500',
        },
      ],
    },
    pool,
  );
  assert.ok(dexStats);
  assert.equal(formatCompactUsd(dexStats.marketCapUsd), '$422.50M');
  assert.equal(formatCompactUsd(1_450_000_000), '$1.45B');
  assert.equal(formatCompactUsd(null), '--');
  assert.equal(formatPctChange(1.25), '+1.25%');
});

test('micro-jitter price noise does not spike to top edge and downtrend history seeds accurately', () => {
  // Tiny $0.01 noise on a $200 asset (0.005%) should stay close to center instead of stretching 0 -> 100% height
  const microNoise = Array.from({ length: 10 }, (_, idx) => ({
    timestamp: 1000 + idx,
    close: idx === 9 ? 200.01 : 200.0,
  }));
  const geom = buildSparklineGeometry(microNoise, 380, 148, 8, 14, undefined, 58);
  assert.ok(geom);
  const firstY = geom.coords[0].y;
  const lastY = geom.coords[9].y;
  const verticalJump = Math.abs(firstY - lastY);
  // With 0.08% minimum visual span ($0.16), a $0.01 step is ~6.25% of plot height (~7.5px), NOT 120px!
  assert.equal(verticalJump < 15, true);

  // Downtrending candle history should summarize as 'down' rather than flat or falsely 'up'
  const nowSec = 1_796_000_300;
  const downCandles = [
    { timestamp: nowSec - 120, open: 205, high: 205.2, low: 202.8, close: 203 },
    { timestamp: nowSec - 60, open: 203, high: 203.1, low: 200.5, close: 201 },
  ];
  const downTicks = seedSecondTicksFromData(downCandles, [], 200.5, nowSec, 120);
  const summary = summarizePoolPriceWindow(downTicks.slice(-60));
  assert.ok(summary);
  assert.equal(summary.direction, 'down');
  assert.equal(summary.changeUsd < 0, true);

  // Timeframe selector switches cleanly between live ticks, 5s live candles, 15m, and 1h
  const liveLine = selectChartSeriesForTimeframe('live', downCandles, downTicks, 'line');
  assert.equal(liveLine.series.length, 60);
  assert.equal(liveLine.includeSeconds, true);

  const liveCandles = selectChartSeriesForTimeframe('live', downCandles, downTicks, 'candles');
  assert.equal(liveCandles.label, 'Live · 5s');
  assert.equal(liveCandles.series.length <= 18, true);

  const tf15m = selectChartSeriesForTimeframe('15m', downCandles, downTicks, 'line');
  assert.equal(tf15m.label, '15m');
  assert.equal(tf15m.includeSeconds, false);
  assert.equal(tf15m.series.length, 2);
});

test('resolveRoundLockReference and computeRoundWatchRenderInfo track running round direction for non-betting viewers', async () => {
  const { computeRoundWatchRenderInfo } = await import('./poolChart');
  const { resolveRoundLockReference } = await import('./entryMarker');
  const { RoundOutcome, RoundPhase, RoundStatus } = await import('./constants');

  const round = {
    id: 55n,
    assetId: 1,
    duration: 60,
    lockTime: 1020n,
    endTime: 1080n,
    feeBps: 300,
    status: RoundStatus.Open,
    outcome: RoundOutcome.None,
    upPool: 2_000_000n,
    downPool: 1_000_000n,
    distributable: 0n,
    unpaid: 0n,
    claimedStake: 0n,
    openPrice: 0n,
    closePrice: 0n,
    phase: RoundPhase.Locked,
  };

  const ticks = [
    { timestamp: 1000, close: 200.0 },
    { timestamp: 1019, close: 201.0 },
    { timestamp: 1025, close: 202.5 },
  ];

  const watch = resolveRoundLockReference({
    round,
    livePrice: 203.0,
    points: [],
    secondTicks: ticks,
    nowSec: 1030,
  });
  assert.ok(watch);
  assert.equal(watch.lockPrice, 201.0);
  assert.equal(watch.leadingSide, Side.Up);
  assert.equal(watch.priceDiffUsd, 2.0);
  assert.equal(watch.isEstimatedFromPool, true);

  const renderInfo = computeRoundWatchRenderInfo(
    watch,
    203.0,
    ticks,
    360,
    120,
    200,
    204,
    6,
    16,
  );
  assert.ok(renderInfo);
  assert.equal(renderInfo.leadingSide, Side.Up);
  assert.ok(renderInfo.lockX !== null && renderInfo.lockX > 6);
  assert.ok(renderInfo.lockY > 16 && renderInfo.lockY < 104);

  // Empty locked round should return null for spectator lock watch
  const emptyWatch = resolveRoundLockReference({
    round: { ...round, upPool: 0n, downPool: 0n },
    livePrice: 203.0,
    points: [],
    secondTicks: ticks,
    nowSec: 1030,
  });
  assert.equal(emptyWatch, null);
});


