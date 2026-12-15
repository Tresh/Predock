import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  CandlestickChart,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Minimize2,
} from 'lucide-react';
import type { MarketAsset } from '../lib/assets';
import type { TxFeedback } from '../hooks/usePredictionMarket';
import {
  getInitialChartTimeframe,
  getInitialChartVisualMode,
  saveChartTimeframe,
  saveChartVisualMode,
} from '../lib/chartPreferences';
import {
  MAX_STAKE_USDC,
  MIN_STAKE_USDC,
  RoundPhase,
  Side,
  type AssetConfig,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import {
  analyzePoolPriceWindow,
  buildCandlesGeometry,
  buildSparklineGeometry,
  computeEntryMarkerRenderInfo,
  computeLiveMarketCapUsd,
  computeRoundWatchRenderInfo,
  formatCandleTime,
  formatCompactUsd,
  formatShortSignedUsd,
  formatUsdChange,
  formatUsdPrice,
  getFullChartWebUrl,
  selectChartSeriesForTimeframe,
  summarizePoolPriceWindow,
  type ChartEntryMarker,
  type ChartViewTimeframe,
  type ChartVisualMode,
  type PoolMarketStats,
  type PoolPricePoint,
  type PoolPriceSummary,
  type RoundLockReference,
} from '../lib/poolChart';
import {
  assetHasOpenRound,
  computePoolSplit,
  estimateSidePayoutUsdc,
  formatDollarNumber,
  formatDollarUsdc,
  getRoundDisplayState,
  hasOppositePoolMoney,
  isPositionClaimable,
  parseUsdcInput,
  validateStake,
} from '../lib/predictionMath';
import {
  playSideSelectSound,
  playTapSound,
} from '../lib/soundEffects';
import {
  WAKE_ERROR_MESSAGE,
  WAKE_TIMEOUT_MESSAGE,
  type WakeAssetStatus,
} from '../lib/workerWake';

interface ChartFullscreenModalProps {
  open: boolean;
  onClose: () => void;
  assetTicker: string;
  assets?: ReadonlyArray<MarketAsset>;
  selectedAssetId?: number | null;
  rounds?: ReadonlyArray<
    Pick<RoundData, 'assetId' | 'status' | 'phase' | 'upPool' | 'downPool'>
  >;
  onSelectAsset?: (assetId: number) => void;
  poolAddress?: string | null;
  points: PoolPricePoint[];
  secondTicks: PoolPricePoint[];
  summary: PoolPriceSummary | null;
  livePrice: number | null;
  marketStats?: PoolMarketStats | null;
  loading: boolean;
  error: string | null;
  entryMarker?: ChartEntryMarker | null;
  roundWatch?: RoundLockReference | null;
  round: RoundData | null;
  position: PositionData | undefined;
  roundCap: bigint | null;
  assetConfig?: AssetConfig;
  wakeStatus?: WakeAssetStatus | null;
  waitingTimedOut?: boolean;
  authenticated: boolean;
  isWrongNetwork: boolean;
  txFeedback: TxFeedback;
  onRetryWake?: () => void;
  onResetTxFeedback: () => void;
  onConnectWallet: () => void;
  onSwitchNetwork: () => Promise<void>;
  onPlaceBet: (round: RoundData, side: number, amount: bigint) => Promise<void>;
  onClaim: (roundId: bigint) => Promise<void>;
}

const FS_VIEW_W = 800;
const FS_VIEW_H = 360;
const FS_PAD_X = 12;
const FS_PAD_RIGHT = 12;
const FS_PAD_Y = 24;

const PRESET_AMOUNTS = [1, 5, 10, 25] as const;

const TIMEFRAME_OPTIONS: Array<{ id: ChartViewTimeframe; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: '15m', label: '15m' },
  { id: '1h', label: '1h' },
];

export function ChartFullscreenModal({
  open,
  onClose,
  assetTicker,
  assets = [],
  selectedAssetId = null,
  rounds = [],
  onSelectAsset,
  poolAddress = null,
  points,
  secondTicks,
  summary: fallbackSummary,
  livePrice,
  marketStats = null,
  loading,
  error,
  entryMarker = null,
  roundWatch = null,
  round,
  position,
  roundCap,
  assetConfig,
  wakeStatus = null,
  waitingTimedOut = false,
  authenticated,
  isWrongNetwork,
  txFeedback,
  onRetryWake,
  onResetTxFeedback,
  onConnectWallet,
  onSwitchNetwork,
  onPlaceBet,
  onClaim,
}: ChartFullscreenModalProps) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `predock-fs-area-${uid}`;
  const winClipAboveId = `fs-clip-above-${uid}`;
  const winClipBelowId = `fs-clip-below-${uid}`;

  const [timeframe, setTimeframe] = useState<ChartViewTimeframe>(() =>
    getInitialChartTimeframe(),
  );
  const [visualMode, setVisualMode] = useState<ChartVisualMode>(() =>
    getInitialChartVisualMode(),
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [stakeInput, setStakeInput] = useState<string>('1');
  const [customOpen, setCustomOpen] = useState<boolean>(false);
  const [pendingBetSide, setPendingBetSide] = useState<number | null>(null);
  const [assetMenuOpen, setAssetMenuOpen] = useState<boolean>(false);
  const [nowSeconds, setNowSeconds] = useState<number>(() =>
    Math.floor(Date.now() / 1000),
  );

  const customInputRef = useRef<HTMLInputElement | null>(null);
  const assetMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setAssetMenuOpen(false);
      return;
    }
    const id = window.setInterval(() => {
      setNowSeconds(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (assetMenuOpen) {
          setAssetMenuOpen(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, assetMenuOpen, onClose]);

  useEffect(() => {
    if (!assetMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        assetMenuRef.current &&
        e.target instanceof Node &&
        !assetMenuRef.current.contains(e.target)
      ) {
        setAssetMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [assetMenuOpen]);

  useEffect(() => {
    setHoverIdx(null);
  }, [poolAddress, timeframe, visualMode, open]);

  useEffect(() => {
    if (customOpen && open) {
      customInputRef.current?.focus();
    }
  }, [customOpen, open]);

  useEffect(() => {
    if (txFeedback.stage !== 'confirm_wallet' && txFeedback.stage !== 'pending') {
      setPendingBetSide(null);
    }
  }, [txFeedback.stage]);

  const sortedAssets = useMemo(() => {
    const liveIds = new Set(
      assets.filter((asset) => assetHasOpenRound(rounds, asset.id)).map((asset) => asset.id),
    );
    return [...assets].sort((a, b) => {
      const aLive = liveIds.has(a.id) ? 0 : 1;
      const bLive = liveIds.has(b.id) ? 0 : 1;
      return aLive - bLive;
    });
  }, [assets, rounds]);

  const {
    series: activePoints,
    includeSeconds,
    label: timeframeLabel,
  } = useMemo(
    () => selectChartSeriesForTimeframe(timeframe, points, secondTicks, visualMode),
    [timeframe, points, secondTicks, visualMode],
  );

  const anchorPrices = useMemo(() => {
    const anchors: number[] = [];
    if (entryMarker && entryMarker.entryPrice > 0) {
      anchors.push(entryMarker.entryPrice);
    } else if (roundWatch && roundWatch.lockPrice > 0) {
      anchors.push(roundWatch.lockPrice);
    }
    return anchors.length > 0 ? anchors : undefined;
  }, [entryMarker, roundWatch]);

  const summary = useMemo(
    () => summarizePoolPriceWindow(activePoints) ?? fallbackSummary,
    [activePoints, fallbackSummary],
  );

  const analysis = useMemo(
    () => analyzePoolPriceWindow(activePoints),
    [activePoints],
  );

  const lineGeom = useMemo(
    () =>
      buildSparklineGeometry(
        activePoints,
        FS_VIEW_W,
        FS_VIEW_H,
        FS_PAD_X,
        FS_PAD_Y,
        anchorPrices,
        FS_PAD_RIGHT,
      ),
    [activePoints, anchorPrices],
  );

  const candlesGeom = useMemo(
    () =>
      visualMode === 'candles'
        ? buildCandlesGeometry(
            activePoints,
            FS_VIEW_W,
            FS_VIEW_H,
            FS_PAD_X,
            FS_PAD_Y,
            anchorPrices,
            FS_PAD_RIGHT,
          )
        : null,
    [visualMode, activePoints, anchorPrices],
  );

  const activeGeomBounds =
    visualMode === 'candles' && candlesGeom ? candlesGeom : lineGeom;
  const minPrice = activeGeomBounds?.minPrice ?? 0;
  const maxPrice = activeGeomBounds?.maxPrice ?? 0;
  const midPrice = minPrice > 0 && maxPrice > 0 ? (minPrice + maxPrice) / 2 : 0;

  const inspectedPoint =
    hoverIdx !== null && activePoints[hoverIdx] ? activePoints[hoverIdx] : null;

  const currentSpotPrice =
    livePrice ?? summary?.latestPrice ?? activePoints[activePoints.length - 1]?.close ?? 0;

  const shownPrice = inspectedPoint ? inspectedPoint.close : currentSpotPrice;
  const shownMarketCapUsd = useMemo(
    () => computeLiveMarketCapUsd(shownPrice > 0 ? shownPrice : null, marketStats),
    [shownPrice, marketStats],
  );

  const entryInfo = useMemo(() => {
    if (!entryMarker || minPrice <= 0 || maxPrice <= 0) return null;
    return computeEntryMarkerRenderInfo(
      entryMarker,
      currentSpotPrice,
      activePoints,
      FS_VIEW_W,
      FS_VIEW_H,
      minPrice,
      maxPrice,
      FS_PAD_X,
      FS_PAD_Y,
      FS_PAD_RIGHT,
    );
  }, [entryMarker, currentSpotPrice, activePoints, minPrice, maxPrice]);

  const watchInfo = useMemo(() => {
    if (entryInfo || !roundWatch || minPrice <= 0 || maxPrice <= 0) return null;
    return computeRoundWatchRenderInfo(
      roundWatch,
      currentSpotPrice,
      activePoints,
      FS_VIEW_W,
      FS_VIEW_H,
      minPrice,
      maxPrice,
      FS_PAD_X,
      FS_PAD_Y,
      FS_PAD_RIGHT,
    );
  }, [entryInfo, roundWatch, currentSpotPrice, activePoints, minPrice, maxPrice]);

  const mapPriceToSvgY = (price: number): number => {
    const plotH = FS_VIEW_H - FS_PAD_Y * 2;
    const span = maxPrice - minPrice;
    if (span <= 1e-9 || price <= 0) {
      return FS_PAD_Y + plotH / 2;
    }
    const norm = Math.max(0, Math.min(1, (price - minPrice) / span));
    return Number((FS_PAD_Y + (1 - norm) * plotH).toFixed(2));
  };

  const currentLiveY =
    visualMode === 'candles'
      ? mapPriceToSvgY(currentSpotPrice)
      : (lineGeom?.lastY ?? mapPriceToSvgY(currentSpotPrice));

  const hoverPointCoords = useMemo(() => {
    if (hoverIdx === null || !inspectedPoint) return null;
    if (visualMode === 'candles' && candlesGeom?.bars[hoverIdx]) {
      const bar = candlesGeom.bars[hoverIdx];
      return {
        x: bar.x,
        y: mapPriceToSvgY(inspectedPoint.close),
        barWidth: bar.barWidth,
      };
    }
    if (lineGeom?.coords[hoverIdx]) {
      return {
        x: lineGeom.coords[hoverIdx].x,
        y: lineGeom.coords[hoverIdx].y,
        barWidth: 0,
      };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverIdx, inspectedPoint, visualMode, candlesGeom, lineGeom, minPrice, maxPrice]);

  const timeTicks = useMemo(() => {
    if (activePoints.length < 2) return null;
    const lastIdx = activePoints.length - 1;
    const indices = [
      0,
      Math.floor(lastIdx * 0.25),
      Math.floor(lastIdx * 0.5),
      Math.floor(lastIdx * 0.75),
      lastIdx,
    ];
    return indices.map((idx, pos) => ({
      key: `${pos}-${activePoints[idx].timestamp}`,
      label:
        pos === indices.length - 1 && timeframe === 'live'
          ? 'Now'
          : formatCandleTime(activePoints[idx].timestamp, includeSeconds),
    }));
  }, [activePoints, includeSeconds, timeframe]);

  // Round & Betting Calculations
  const userAlreadySide =
    position && position.amount > 0n ? position.side : Side.None;
  const effectiveMinStake =
    assetConfig && assetConfig.minStake > 0n ? assetConfig.minStake : MIN_STAKE_USDC;
  const effectiveMaxStake =
    assetConfig && assetConfig.maxStake > 0n ? assetConfig.maxStake : MAX_STAKE_USDC;
  const currentPot = round ? round.upPool + round.downPool : 0n;
  const parsedStake = useMemo(() => parseUsdcInput(stakeInput), [stakeInput]);
  const existingAmount = position?.amount ?? 0n;
  const stakeValidation = useMemo(
    () =>
      validateStake(parsedStake, existingAmount, {
        minStake: effectiveMinStake,
        maxStake: effectiveMaxStake,
        roundCap,
        currentPot,
      }),
    [parsedStake, existingAmount, effectiveMinStake, effectiveMaxStake, roundCap, currentPot],
  );

  const displayState = getRoundDisplayState(round, nowSeconds);
  const {
    isBettingActive,
    isRunningRound,
    isSettlingWithBets,
    isWaitingForNextRound,
    activeSecondsLeft,
    activeFormatted,
    nextRoundLabel,
  } = displayState;
  const isBettingOpen = Boolean(round && round.phase === RoundPhase.Betting && isBettingActive);
  const currentRoundClaimable = Boolean(
    round && isPositionClaimable(round.status, round.outcome, position),
  );
  const wakeFailed = Boolean(wakeStatus?.failed);
  const wakeInFlight = Boolean(wakeStatus?.inFlight);
  const isWakeTimedOut = Boolean(waitingTimedOut && !wakeFailed && !wakeInFlight);
  const stopWaitingSpinner = Boolean(
    isWaitingForNextRound && (wakeFailed || isWakeTimedOut),
  );
  const isBusy =
    txFeedback.stage === 'confirm_wallet' || txFeedback.stage === 'pending';

  const effectiveFeeBps = round?.feeBps ?? 300;
  const effectiveUpPool = round?.upPool ?? 0n;
  const effectiveDownPool = round?.downPool ?? 0n;
  const upHasOppositeMoney = round
    ? hasOppositePoolMoney(round.upPool, round.downPool, Side.Up)
    : false;
  const downHasOppositeMoney = round
    ? hasOppositePoolMoney(round.upPool, round.downPool, Side.Down)
    : false;
  const isOneSidedRound = Boolean(
    round && (round.upPool === 0n || round.downPool === 0n),
  );
  const poolSplit = computePoolSplit(effectiveUpPool, effectiveDownPool);
  const stakeForEstimate = parsedStake && parsedStake > 0n ? parsedStake : 1_000_000n;
  const upPayoutDisplay = upHasOppositeMoney
    ? estimateSidePayoutUsdc(
        effectiveUpPool,
        effectiveDownPool,
        effectiveFeeBps,
        Side.Up,
        stakeForEstimate,
      )
    : null;
  const downPayoutDisplay = downHasOppositeMoney
    ? estimateSidePayoutUsdc(
        effectiveUpPool,
        effectiveDownPool,
        effectiveFeeBps,
        Side.Down,
        stakeForEstimate,
      )
    : null;

  const canBetUp =
    Boolean(round) &&
    isBettingActive &&
    !isBusy &&
    !isWrongNetwork &&
    authenticated &&
    stakeValidation.valid &&
    userAlreadySide !== Side.Down;
  const canBetDown =
    Boolean(round) &&
    isBettingActive &&
    !isBusy &&
    !isWrongNetwork &&
    authenticated &&
    stakeValidation.valid &&
    userAlreadySide !== Side.Up;

  const handleSideBetClick = async (side: number) => {
    onResetTxFeedback();
    playSideSelectSound(side);
    if (!authenticated) {
      onConnectWallet();
      return;
    }
    if (isWrongNetwork) {
      await onSwitchNetwork();
      return;
    }
    if (!round || !isBettingActive || !stakeValidation.valid || !parsedStake) {
      return;
    }
    setPendingBetSide(side);
    await onPlaceBet(round, side, parsedStake);
  };

  if (!open) return null;

  const isUp = summary?.direction === 'up';
  const isDown = summary?.direction === 'down';
  const hasPriceMoved = Boolean(
    summary &&
      (Math.abs(summary.changeUsd) >= 0.005 || Math.abs(summary.changePct) >= 0.005),
  );
  const strokeColor = entryInfo
    ? entryInfo.isWinning || entryInfo.isTied
      ? '#22C55E'
      : '#EF4444'
    : watchInfo
      ? watchInfo.leadingSide === Side.Up
        ? '#22C55E'
        : watchInfo.leadingSide === Side.Down
          ? '#EF4444'
          : '#64748B'
      : isDown
        ? '#EF4444'
        : isUp && hasPriceMoved
          ? '#22C55E'
          : '#64748B';
  const changeTone = isDown
    ? 'text-red-600 dark:text-red-400 bg-red-500/10'
    : isUp && hasPriceMoved
      ? 'text-green-700 dark:text-green-400 bg-green-500/10'
      : 'text-slate-600 dark:text-slate-300 bg-slate-500/10';

  const entryIsUpBet = entryMarker?.side === Side.Up;
  const aboveColor = entryIsUpBet ? '#22C55E' : '#EF4444';
  const belowColor = entryIsUpBet ? '#EF4444' : '#22C55E';
  const entryLineColor = entryIsUpBet ? '#22C55E' : '#EF4444';
  const watchLineColor =
    watchInfo?.leadingSide === Side.Up
      ? '#22C55E'
      : watchInfo?.leadingSide === Side.Down
        ? '#EF4444'
        : '#94A3B8';

  const displayTicker = assetTicker || 'Market';
  const fullChartUrl = poolAddress
    ? marketStats?.externalChartUrl ?? getFullChartWebUrl(poolAddress)
    : null;

  const liveBadgeTopPct = Math.max(8, Math.min(92, (currentLiveY / FS_VIEW_H) * 100));
  const entryBadgeTopPct = entryInfo
    ? Math.max(8, Math.min(92, (entryInfo.entryY / FS_VIEW_H) * 100))
    : 50;
  const watchBadgeTopPct = watchInfo
    ? Math.max(8, Math.min(92, (watchInfo.lockY / FS_VIEW_H) * 100))
    : 50;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePoints.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * FS_VIEW_W;
    const plotSpan = Math.max(1, FS_VIEW_W - FS_PAD_X - FS_PAD_RIGHT);
    const relPlotX = Math.max(0, Math.min(1, (svgX - FS_PAD_X) / plotSpan));
    const idx =
      visualMode === 'candles'
        ? Math.min(activePoints.length - 1, Math.floor(relPlotX * activePoints.length))
        : Math.round(relPlotX * (activePoints.length - 1));
    setHoverIdx(idx);
  };

  const isUrgent =
    (isBettingActive || isRunningRound) &&
    activeSecondsLeft > 0 &&
    activeSecondsLeft <= 10;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${displayTicker} full screen interactive chart`}
      data-testid="chart-fullscreen-modal"
      className="fixed inset-0 z-[45] h-[100dvh] w-full bg-[#DCE4EE] dark:bg-[#050608] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Top Header: Ticker, Live Price, Change, MCap, DexScreener link, Exit button */}
      <header className="shrink-0 bg-white/95 dark:bg-[#111318] border-b border-slate-300/70 dark:border-white/[0.08] px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {assets.length > 0 && onSelectAsset ? (
              <div ref={assetMenuRef} className="relative">
                <button
                  type="button"
                  data-testid="fs-asset-dropdown-toggle"
                  aria-haspopup="listbox"
                  aria-expanded={assetMenuOpen}
                  aria-label={`Switch market (${displayTicker})`}
                  onClick={() => {
                    playTapSound();
                    setAssetMenuOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 rounded-xl px-2 py-1 -ml-2 border transition-colors cursor-pointer ${
                    assetMenuOpen
                      ? 'bg-slate-100 border-slate-300/80 dark:bg-white/[0.08] dark:border-white/[0.12]'
                      : 'border-transparent hover:bg-slate-100 hover:border-slate-200/80 dark:hover:bg-white/[0.07] dark:hover:border-white/[0.08]'
                  }`}
                >
                  <span className="font-display font-black text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                    {displayTicker}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-4 h-4 text-slate-500 dark:text-slate-400 transition-transform duration-150 shrink-0 ${
                      assetMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {assetMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Markets"
                    data-testid="fs-asset-dropdown-menu"
                    className="absolute left-0 top-full mt-1.5 z-50 min-w-[210px] sm:min-w-[235px] max-w-[calc(100vw-24px)] max-h-[60dvh] overflow-y-auto overscroll-contain chat-scroll rounded-2xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/[0.08] shadow-xl p-1.5 flex flex-col gap-1 animate-chat-in"
                  >
                    {sortedAssets.map((asset) => {
                      const isSelected = asset.id === selectedAssetId;
                      const isOpen = assetHasOpenRound(rounds, asset.id);
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-testid={`fs-asset-option-${asset.id}`}
                          onClick={() => {
                            if (asset.id !== selectedAssetId) {
                              playTapSound();
                              onResetTxFeedback();
                              onSelectAsset(asset.id);
                            }
                            setAssetMenuOpen(false);
                          }}
                          className={`w-full rounded-xl border px-2.5 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-green-500/10 border-green-500/50 text-slate-950 dark:text-white'
                              : 'border-transparent hover:bg-slate-100/80 dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <Check
                              aria-hidden="true"
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isSelected
                                  ? 'text-green-600 dark:text-green-400 opacity-100'
                                  : 'opacity-0'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="font-display font-bold text-xs sm:text-sm tracking-tight truncate">
                                {asset.ticker}
                              </div>
                              {asset.name && asset.name !== asset.ticker && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {asset.name}
                                </div>
                              )}
                            </div>
                          </div>

                          <span
                            className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                              isOpen
                                ? 'text-green-600 dark:text-green-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {isOpen ? 'Live' : 'Next round'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <h2 className="font-display font-black text-base sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                {displayTicker}
              </h2>
            )}
            <span className="font-mono font-bold text-base sm:text-xl text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
              {summary && !error ? formatUsdPrice(shownPrice) : '--'}
            </span>
          </div>

          {summary && !error && hasPriceMoved && (
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono font-semibold text-xs tabular-nums whitespace-nowrap ${changeTone}`}
            >
              {isUp ? (
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{formatUsdChange(summary.changeUsd, summary.changePct)}</span>
            </span>
          )}

          {shownMarketCapUsd !== null && (
            <span className="hidden sm:inline font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
              MCap {formatCompactUsd(shownMarketCapUsd)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {fullChartUrl && (
            <a
              href={fullChartUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="full-chart-link"
              aria-label={`Open ${displayTicker} on DexScreener`}
              className="h-9 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.08] text-xs font-semibold text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">DexScreener</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          )}

          <button
            type="button"
            data-testid="chart-fullscreen-close"
            aria-label="Exit full screen chart"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Minimize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* Main Chart Workspace */}
      <div className="flex-1 min-h-0 flex flex-col p-2.5 sm:p-4 gap-2.5 max-w-[1440px] w-full mx-auto">
        {/* Interactive Controls + Window Metrics */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label="Chart timeframe"
              className="inline-flex items-center rounded-xl bg-white/90 dark:bg-[#141517] border border-slate-300/70 dark:border-white/[0.08] p-0.5 shadow-2xs"
            >
              {TIMEFRAME_OPTIONS.map((opt) => {
                const active = timeframe === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`chart-tf-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      if (timeframe !== opt.id) playTapSound();
                      setTimeframe(opt.id);
                      saveChartTimeframe(opt.id);
                    }}
                    className={`px-3 py-1 rounded-lg font-mono text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-[#22C55E] dark:text-[#04150B]'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Chart style"
              className="inline-flex items-center rounded-xl bg-white/90 dark:bg-[#141517] border border-slate-300/70 dark:border-white/[0.08] p-0.5 shadow-2xs"
            >
              <button
                type="button"
                data-testid="chart-mode-line"
                aria-label="Line chart"
                aria-pressed={visualMode === 'line'}
                onClick={() => {
                  if (visualMode !== 'line') playTapSound();
                  setVisualMode('line');
                  saveChartVisualMode('line');
                }}
                className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                  visualMode === 'line'
                    ? 'bg-slate-900 text-white dark:bg-[#22C55E] dark:text-[#04150B]'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span className="hidden min-[420px]:inline">Line</span>
              </button>
              <button
                type="button"
                data-testid="chart-mode-candles"
                aria-label="Candlestick chart"
                aria-pressed={visualMode === 'candles'}
                onClick={() => {
                  if (visualMode !== 'candles') playTapSound();
                  setVisualMode('candles');
                  saveChartVisualMode('candles');
                }}
                className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                  visualMode === 'candles'
                    ? 'bg-slate-900 text-white dark:bg-[#22C55E] dark:text-[#04150B]'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span className="hidden min-[420px]:inline">Candles</span>
              </button>
            </div>
          </div>

          {/* Unboxed High / Low / Avg / Range Meter */}
          {analysis && !error && (
            <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 font-mono text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 tabular-nums">
              <span>H {formatUsdPrice(analysis.high)}</span>
              <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span>L {formatUsdPrice(analysis.low)}</span>
              <span className="hidden sm:inline text-slate-400 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline">Avg {formatUsdPrice(analysis.average)}</span>
              <div
                className="hidden md:flex items-center gap-1.5 pl-1"
                title={`Price at ${analysis.rangePositionPct}% of ${timeframeLabel} range`}
              >
                <div className="w-16 h-1.5 rounded-full bg-slate-300/80 dark:bg-white/[0.1] overflow-hidden">
                  <div
                    style={{ width: `${Math.max(6, Math.min(100, analysis.rangePositionPct))}%` }}
                    className={`h-full rounded-full ${
                      isDown
                        ? 'bg-[#EF4444]'
                        : isUp && hasPriceMoved
                          ? 'bg-[#22C55E]'
                          : 'bg-slate-500'
                    }`}
                  />
                </div>
                <span
                  className={`font-semibold ${
                    analysis.signal === 'Bullish'
                      ? 'text-green-700 dark:text-green-400'
                      : analysis.signal === 'Bearish'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {analysis.signal}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* High-Contrast Obsidian Trading Canvas Card */}
        <div
          className="relative flex-1 min-h-[200px] w-full rounded-2xl bg-[#0B0F17] text-slate-100 border border-slate-800/90 dark:border-white/[0.08] overflow-hidden flex flex-col shadow-sm"
          style={{
            backgroundImage:
              strokeColor === '#22C55E'
                ? 'radial-gradient(85% 65% at 75% 20%, rgba(34, 197, 94, 0.14), rgba(11, 15, 23, 0) 70%)'
                : strokeColor === '#EF4444'
                  ? 'radial-gradient(85% 65% at 75% 20%, rgba(239, 68, 68, 0.14), rgba(11, 15, 23, 0) 70%)'
                  : 'radial-gradient(85% 65% at 75% 20%, rgba(100, 116, 139, 0.12), rgba(11, 15, 23, 0) 70%)',
          }}
        >
          {loading && activePoints.length === 0 ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-sm text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-[#22C55E]" />
              <span>Loading {displayTicker} chart...</span>
            </div>
          ) : error || !activeGeomBounds ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm font-medium text-slate-400 px-4 text-center">
                Chart unavailable right now
              </p>
            </div>
          ) : (
            <>
              <div className="relative flex-1 min-h-0 w-full flex items-stretch">
                {/* Interactive Plot SVG */}
                <div className="relative flex-1 min-w-0 h-full">
                  <svg
                    viewBox={`0 0 ${FS_VIEW_W} ${FS_VIEW_H}`}
                    preserveAspectRatio="none"
                    onPointerMove={handlePointerMove}
                    onPointerDown={handlePointerMove}
                    onPointerLeave={() => setHoverIdx(null)}
                    className="w-full h-full block touch-none select-none cursor-crosshair"
                    role="img"
                    aria-label={`${displayTicker} ${timeframeLabel} ${visualMode} interactive chart`}
                  >
                    <defs>
                      <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
                        <stop offset="65%" stopColor={strokeColor} stopOpacity="0.10" />
                        <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                      </linearGradient>

                      {entryInfo && (
                        <>
                          <clipPath id={winClipAboveId}>
                            <rect x="0" y="0" width={FS_VIEW_W} height={entryInfo.entryY} />
                          </clipPath>
                          <clipPath id={winClipBelowId}>
                            <rect
                              x="0"
                              y={entryInfo.entryY}
                              width={FS_VIEW_W}
                              height={Math.max(0, FS_VIEW_H - entryInfo.entryY)}
                            />
                          </clipPath>
                        </>
                      )}
                    </defs>

                    {/* 5 horizontal coordinate gridlines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const gy = FS_PAD_Y + frac * (FS_VIEW_H - FS_PAD_Y * 2);
                      return (
                        <line
                          key={`h-${frac}`}
                          x1={FS_PAD_X}
                          y1={gy}
                          x2={FS_VIEW_W - FS_PAD_RIGHT}
                          y2={gy}
                          stroke="rgba(255, 255, 255, 0.065)"
                          strokeWidth="1"
                          strokeDasharray="3 4"
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    })}

                    {/* Subtle vertical time gridlines matching bottom timestamps */}
                    {[0.25, 0.5, 0.75].map((frac) => {
                      const gx = FS_PAD_X + frac * (FS_VIEW_W - FS_PAD_X - FS_PAD_RIGHT);
                      return (
                        <line
                          key={`v-${frac}`}
                          x1={gx}
                          y1={FS_PAD_Y}
                          x2={gx}
                          y2={FS_VIEW_H - FS_PAD_Y}
                          stroke="rgba(255, 255, 255, 0.045)"
                          strokeWidth="1"
                          strokeDasharray="3 5"
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    })}

                    {/* Live spot guide */}
                    {currentSpotPrice > 0 && (
                      <line
                        x1={FS_PAD_X}
                        y1={currentLiveY}
                        x2={FS_VIEW_W - FS_PAD_RIGHT}
                        y2={currentLiveY}
                        stroke={strokeColor}
                        strokeOpacity="0.45"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}

                    {/* Lock/end vertical marker when active round falls inside visible window */}
                    {entryInfo?.lockX !== null && entryInfo?.lockX !== undefined && (
                      <line
                        x1={entryInfo.lockX}
                        y1={FS_PAD_Y}
                        x2={entryInfo.lockX}
                        y2={FS_VIEW_H - FS_PAD_Y}
                        stroke="#94A3B8"
                        strokeOpacity="0.4"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}

                    {visualMode === 'candles' && candlesGeom ? (
                      <g data-testid="fs-chart-candles-layer">
                        {hoverPointCoords && (
                          <rect
                            x={hoverPointCoords.x - Math.max(6, hoverPointCoords.barWidth * 0.75)}
                            y={FS_PAD_Y - 6}
                            width={Math.max(12, hoverPointCoords.barWidth * 1.5)}
                            height={FS_VIEW_H - FS_PAD_Y * 2 + 12}
                            fill="currentColor"
                            className="text-slate-900/[0.05] dark:text-white/[0.06]"
                            rx="2"
                          />
                        )}
                        {candlesGeom.bars.map((bar, idx) => {
                          const barColor = bar.isUp ? '#22C55E' : '#EF4444';
                          const isHovered = hoverIdx === idx;
                          return (
                            <g key={activePoints[idx]?.timestamp ?? idx}>
                              <line
                                x1={bar.x}
                                y1={bar.wickTopY}
                                x2={bar.x}
                                y2={bar.wickBottomY}
                                stroke={barColor}
                                strokeWidth={isHovered ? '2' : '1.4'}
                                vectorEffect="non-scaling-stroke"
                              />
                              <rect
                                x={bar.x - bar.barWidth / 2}
                                y={bar.bodyTopY}
                                width={bar.barWidth}
                                height={bar.bodyHeight}
                                fill={barColor}
                                fillOpacity={isHovered ? 1 : 0.88}
                                rx="1"
                              />
                            </g>
                          );
                        })}
                      </g>
                    ) : (
                      lineGeom && (
                        <>
                          {entryInfo ? (
                            <>
                              <path
                                d={lineGeom.areaPath}
                                fill={aboveColor}
                                fillOpacity="0.16"
                                clipPath={`url(#${winClipAboveId})`}
                              />
                              <path
                                d={lineGeom.areaPath}
                                fill={belowColor}
                                fillOpacity="0.14"
                                clipPath={`url(#${winClipBelowId})`}
                              />
                            </>
                          ) : (
                            <path d={lineGeom.areaPath} fill={`url(#${gradientId})`} />
                          )}

                          {timeframe !== 'live' && activePoints.length >= 5 && (
                            <path
                              d={lineGeom.smaPath}
                              fill="none"
                              stroke="#94A3B8"
                              strokeOpacity="0.55"
                              strokeWidth="1.3"
                              strokeDasharray="4 4"
                              vectorEffect="non-scaling-stroke"
                            />
                          )}

                          <path
                            d={lineGeom.linePath}
                            fill="none"
                            stroke={strokeColor}
                            strokeOpacity="0.22"
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                          />
                          <path
                            d={lineGeom.linePath}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                          />
                        </>
                      )
                    )}

                    {/* Active bet horizontal entry line */}
                    {entryInfo && (
                      <line
                        x1={FS_PAD_X}
                        y1={entryInfo.entryY}
                        x2={FS_VIEW_W - FS_PAD_RIGHT}
                        y2={entryInfo.entryY}
                        stroke={entryLineColor}
                        strokeWidth="1.6"
                        strokeDasharray="6 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}

                    {/* Spectator lock-price horizontal guide for running round */}
                    {watchInfo && (
                      <line
                        x1={FS_PAD_X}
                        y1={watchInfo.lockY}
                        x2={FS_VIEW_W - FS_PAD_RIGHT}
                        y2={watchInfo.lockY}
                        stroke={watchLineColor}
                        strokeOpacity="0.8"
                        strokeWidth="1.5"
                        strokeDasharray="6 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}

                    {/* Crosshair lines */}
                    {hoverPointCoords && (
                      <g>
                        <line
                          x1={hoverPointCoords.x}
                          y1={6}
                          x2={hoverPointCoords.x}
                          y2={FS_VIEW_H - 6}
                          stroke="rgba(226, 232, 240, 0.45)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          vectorEffect="non-scaling-stroke"
                        />
                        <line
                          x1={FS_PAD_X}
                          y1={hoverPointCoords.y}
                          x2={FS_VIEW_W - FS_PAD_RIGHT}
                          y2={hoverPointCoords.y}
                          stroke="rgba(226, 232, 240, 0.35)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          vectorEffect="non-scaling-stroke"
                        />
                      </g>
                    )}
                  </svg>

                  {/* Circular endpoint & markers (HTML positioned so never distorted) */}
                  {visualMode === 'line' && lineGeom && (
                    <>
                      <span
                        aria-hidden="true"
                        style={{
                          left: `${(lineGeom.lastX / FS_VIEW_W) * 100}%`,
                          top: `${(lineGeom.lastY / FS_VIEW_H) * 100}%`,
                          backgroundColor: strokeColor,
                        }}
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full opacity-30"
                      />
                      <span
                        aria-hidden="true"
                        style={{
                          left: `${(lineGeom.lastX / FS_VIEW_W) * 100}%`,
                          top: `${(lineGeom.lastY / FS_VIEW_H) * 100}%`,
                          backgroundColor: strokeColor,
                        }}
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full ring-2 ring-[#0B0F17]"
                      />
                    </>
                  )}

                  {entryInfo && (
                    <span
                      aria-hidden="true"
                      style={{
                        left: `${(entryInfo.entryX / FS_VIEW_W) * 100}%`,
                        top: `${(entryInfo.entryY / FS_VIEW_H) * 100}%`,
                        backgroundColor: entryLineColor,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-[#0B0F17]"
                    />
                  )}

                  {watchInfo && watchInfo.lockX !== null && (
                    <span
                      aria-hidden="true"
                      style={{
                        left: `${(watchInfo.lockX / FS_VIEW_W) * 100}%`,
                        top: `${(watchInfo.lockY / FS_VIEW_H) * 100}%`,
                        backgroundColor: watchLineColor,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-[#0B0F17]"
                    />
                  )}

                  {hoverPointCoords && (
                    <span
                      aria-hidden="true"
                      style={{
                        left: `${(hoverPointCoords.x / FS_VIEW_W) * 100}%`,
                        top: `${(hoverPointCoords.y / FS_VIEW_H) * 100}%`,
                        backgroundColor: strokeColor,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white"
                    />
                  )}

                  {/* Floating OHLC & Timestamp Readout */}
                  {inspectedPoint ? (
                    <div
                      data-testid="fs-chart-inspect-readout"
                      className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-1 rounded-lg bg-[#111827]/95 border border-white/[0.14] font-mono text-[11px] sm:text-xs text-slate-200 tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-0.5 shadow-sm"
                    >
                      <span className="font-semibold text-slate-400">
                        {formatCandleTime(inspectedPoint.timestamp, true)}
                      </span>
                      {visualMode === 'candles' ? (
                        <span>
                          O {formatUsdPrice(inspectedPoint.open ?? inspectedPoint.close)} · H{' '}
                          {formatUsdPrice(inspectedPoint.high ?? inspectedPoint.close)} · L{' '}
                          {formatUsdPrice(inspectedPoint.low ?? inspectedPoint.close)} · C{' '}
                          <strong className="text-white">
                            {formatUsdPrice(inspectedPoint.close)}
                          </strong>
                        </span>
                      ) : (
                        <span className="font-bold text-white">
                          {formatUsdPrice(inspectedPoint.close)}
                        </span>
                      )}
                    </div>
                  ) : entryInfo && entryMarker ? (
                    <div className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-1 rounded-lg bg-[#111827]/95 border border-white/[0.14] font-mono text-[11px] sm:text-xs tabular-nums flex items-center gap-2">
                      <span
                        className={`font-bold ${
                          entryIsUpBet ? 'text-green-400' : 'text-red-400'
                        }`}
                      >
                        {entryIsUpBet ? 'UP' : 'DOWN'} @ {formatUsdPrice(entryMarker.entryPrice)}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          isOneSidedRound
                            ? 'text-slate-300'
                            : entryInfo.isWinning
                              ? 'font-semibold text-green-400'
                              : entryInfo.isTied
                                ? 'text-slate-300'
                                : 'font-semibold text-red-400'
                        }
                      >
                        {isOneSidedRound
                          ? isBettingActive
                            ? 'Refund if no one bets the other side'
                            : 'Full refund (no fee)'
                          : entryInfo.isWinning
                            ? `Est. +$${entryInfo.projectedNetProfitUsdc.toFixed(2)}`
                            : entryInfo.isTied
                              ? 'Even'
                              : `-$${entryMarker.stakeUsdc.toFixed(2)}`}
                      </span>
                    </div>
                  ) : watchInfo && roundWatch ? (
                    <div
                      data-testid="fs-chart-watch-readout"
                      className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-1 rounded-lg bg-[#111827]/95 border border-white/[0.14] font-mono text-[11px] sm:text-xs tabular-nums flex items-center gap-2"
                    >
                      <span className="font-semibold text-slate-300">
                        Lock {formatUsdPrice(roundWatch.lockPrice)}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          watchInfo.leadingSide === Side.Up
                            ? 'font-semibold text-green-400'
                            : watchInfo.leadingSide === Side.Down
                              ? 'font-semibold text-red-400'
                              : 'text-slate-300'
                        }
                      >
                        {watchInfo.leadingSide === Side.Up
                          ? `UP leading (${formatShortSignedUsd(watchInfo.priceDiffUsd)})`
                          : watchInfo.leadingSide === Side.Down
                            ? `DOWN leading (${formatShortSignedUsd(watchInfo.priceDiffUsd)})`
                            : 'Even at lock'}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Right Y-Axis Column */}
                <div
                  aria-hidden="true"
                  className="relative w-[70px] sm:w-[80px] shrink-0 h-full bg-white/[0.025] border-l border-white/[0.08]"
                >
                  {minPrice > 0 && maxPrice > 0 && (
                    <div className="absolute inset-0 flex flex-col justify-between py-3 px-2 text-right font-mono text-[10px] sm:text-[11px] text-slate-400 tabular-nums">
                      <span className={liveBadgeTopPct < 14 ? 'opacity-0' : ''}>
                        {formatUsdPrice(maxPrice)}
                      </span>
                      {maxPrice - minPrice > 1e-6 && (
                        <span className={Math.abs(liveBadgeTopPct - 50) < 12 ? 'opacity-0' : ''}>
                          {formatUsdPrice(midPrice)}
                        </span>
                      )}
                      <span className={liveBadgeTopPct > 86 ? 'opacity-0' : ''}>
                        {formatUsdPrice(minPrice)}
                      </span>
                    </div>
                  )}

                  {currentSpotPrice > 0 && (
                    <div
                      style={{ top: `${liveBadgeTopPct.toFixed(2)}%` }}
                      className={`pointer-events-none absolute right-1.5 -translate-y-1/2 px-1.5 py-0.5 rounded font-mono font-bold text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap shadow-xs ${
                        entryInfo
                          ? entryInfo.isWinning || entryInfo.isTied
                            ? 'bg-[#22C55E] text-[#04150B]'
                            : 'bg-[#EF4444] text-white'
                          : watchInfo
                            ? watchInfo.leadingSide === Side.Up
                              ? 'bg-[#22C55E] text-[#04150B]'
                              : watchInfo.leadingSide === Side.Down
                                ? 'bg-[#EF4444] text-white'
                                : 'bg-slate-200 text-slate-900'
                            : isDown
                              ? 'bg-[#EF4444] text-white'
                              : isUp && hasPriceMoved
                                ? 'bg-[#22C55E] text-[#04150B]'
                                : 'bg-slate-200 text-slate-900'
                      }`}
                    >
                      {formatUsdPrice(currentSpotPrice)}
                    </div>
                  )}

                  {entryInfo &&
                    entryMarker &&
                    Math.abs(liveBadgeTopPct - entryBadgeTopPct) >= 12 && (
                    <div
                      style={{ top: `${entryBadgeTopPct.toFixed(2)}%` }}
                      className={`pointer-events-none absolute right-1.5 -translate-y-1/2 px-1.5 py-0.5 rounded border font-mono font-semibold text-[10px] tabular-nums whitespace-nowrap bg-[#0B0F17]/95 ${
                        entryIsUpBet
                          ? 'border-green-500/70 text-green-400'
                          : 'border-red-500/70 text-red-400'
                      }`}
                    >
                      In {formatUsdPrice(entryMarker.entryPrice)}
                    </div>
                  )}

                  {watchInfo &&
                    roundWatch &&
                    Math.abs(liveBadgeTopPct - watchBadgeTopPct) >= 12 && (
                    <div
                      style={{ top: `${watchBadgeTopPct.toFixed(2)}%` }}
                      className="pointer-events-none absolute right-1.5 -translate-y-1/2 px-1.5 py-0.5 rounded border border-white/25 font-mono font-semibold text-[10px] tabular-nums whitespace-nowrap bg-[#0B0F17]/95 text-slate-200"
                    >
                      Lock {formatUsdPrice(roundWatch.lockPrice)}
                    </div>
                  )}
                </div>
              </div>

              {/* X-Axis Timestamps Footer */}
              {timeTicks && (
                <div
                  data-testid="fs-chart-time-axis"
                  className="shrink-0 px-3 pr-[78px] sm:pr-[88px] py-1.5 bg-white/[0.02] border-t border-white/[0.08] flex items-center justify-between font-mono text-[10px] sm:text-[11px] text-slate-400 tabular-nums whitespace-nowrap"
                >
                  {timeTicks.map((t, idx) => (
                    <span
                      key={t.key}
                      className={idx === 1 || idx === 3 ? 'hidden sm:inline' : ''}
                    >
                      {t.label}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Dock: Round Countdown + Stake + Pool Sentiment + Direct UP & DOWN Action Buttons */}
        <section
          aria-label="Full screen round controls"
          className="shrink-0 rounded-2xl bg-white/95 dark:bg-[#111318] border border-slate-300/70 dark:border-white/[0.08] p-3 sm:p-4 flex flex-col gap-2.5 shadow-2xs"
        >
          {/* Round Countdown & Stake Selector Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center justify-between sm:justify-start flex-wrap gap-x-2.5 gap-y-1 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
                <span className="font-mono text-slate-500 dark:text-slate-400">60s</span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span
                  className={
                    isBettingActive || isRunningRound
                      ? 'text-green-600 dark:text-green-400 font-semibold'
                      : stopWaitingSpinner
                        ? wakeFailed
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : 'text-slate-600 dark:text-slate-300 font-medium'
                        : isWaitingForNextRound || isSettlingWithBets
                          ? 'text-green-600 dark:text-green-400 font-medium'
                          : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {stopWaitingSpinner
                    ? wakeFailed
                      ? 'Market unreachable'
                      : 'Market starting'
                    : isBettingActive
                      ? 'Betting open'
                      : isRunningRound
                        ? userAlreadySide !== Side.None
                          ? 'Bet running'
                          : 'Bet in play'
                        : isSettlingWithBets
                          ? 'Settling round'
                          : 'Next round'}
                </span>
              </div>

              {stopWaitingSpinner ? (
                <div className="flex items-center flex-wrap gap-2">
                  <span
                    className={`font-display font-bold text-xs sm:text-sm ${
                      wakeFailed
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {wakeFailed ? WAKE_ERROR_MESSAGE : WAKE_TIMEOUT_MESSAGE}
                  </span>
                  {onRetryWake && (
                    <button
                      type="button"
                      data-testid="fs-wake-retry-button"
                      onClick={() => {
                        playTapSound();
                        onRetryWake();
                      }}
                      className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-xs cursor-pointer transition-colors"
                    >
                      Retry
                    </button>
                  )}
                </div>
              ) : isWaitingForNextRound || isSettlingWithBets ? (
                <div className="flex items-center gap-1.5 font-display font-bold text-sm text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22C55E] shrink-0" />
                  <span>
                    {isSettlingWithBets ? `Settling · ${nextRoundLabel}` : nextRoundLabel}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span
                    className={`font-display font-black text-xl sm:text-2xl leading-none tabular-nums ${
                      activeSecondsLeft <= 5
                        ? 'text-red-500 dark:text-red-400'
                        : isUrgent
                          ? 'text-amber-500 dark:text-amber-400'
                          : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {activeFormatted}
                  </span>
                  {isRunningRound && (
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      · {nextRoundLabel}
                    </span>
                  )}
                </div>
              )}

              {round && currentPot > 0n && (
                <span className="hidden md:inline font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                  Pot {formatDollarUsdc(currentPot)}
                </span>
              )}
            </div>

            {/* Stake Presets / Custom */}
            <div className="flex items-center gap-1.5">
              {!customOpen ? (
                <>
                  <div className="flex-1 sm:flex-none grid grid-cols-4 gap-1">
                    {PRESET_AMOUNTS.map((preset) => {
                      const presetStr = String(preset);
                      const numericInput = Number(stakeInput.trim());
                      const isSelected =
                        Number.isFinite(numericInput) && numericInput === preset;
                      return (
                        <button
                          key={presetStr}
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            playTapSound();
                            onResetTxFeedback();
                            setStakeInput(presetStr);
                          }}
                          className={`h-8 sm:h-9 px-2.5 rounded-lg font-mono text-xs font-semibold tabular-nums border transition-colors cursor-pointer whitespace-nowrap ${
                            isSelected
                              ? 'bg-green-500/15 border-green-500/60 text-green-700 dark:text-green-300'
                              : 'bg-slate-100/80 hover:bg-slate-100 border-slate-200/80 text-slate-700 dark:bg-[#0D0E10] dark:hover:bg-white/[0.07] dark:border-white/[0.08] dark:text-slate-300'
                          }`}
                        >
                          {formatDollarNumber(preset, 0)}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      playTapSound();
                      setCustomOpen(true);
                    }}
                    className="h-8 sm:h-9 px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    Custom
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-32">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
                      $
                    </span>
                    <input
                      ref={customInputRef}
                      type="text"
                      inputMode="decimal"
                      value={stakeInput}
                      onChange={(e) => {
                        onResetTxFeedback();
                        setStakeInput(e.target.value);
                      }}
                      placeholder={formatDollarUsdc(effectiveMaxStake).slice(1)}
                      disabled={isBusy}
                      aria-label="Play amount in USDC"
                      className="w-full h-8 sm:h-9 pl-6 pr-2.5 rounded-lg bg-slate-50 dark:bg-[#0D0E10] border border-slate-300 dark:border-white/15 focus:border-green-500 focus:outline-none font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white tabular-nums text-right"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setCustomOpen(false);
                    }}
                    className="h-8 sm:h-9 px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-slate-100 dark:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                  >
                    Presets
                  </button>
                </div>
              )}
            </div>
          </div>

          {!isSettlingWithBets &&
            !stopWaitingSpinner &&
            isWaitingForNextRound &&
            wakeStatus?.notAwakeYet && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Round starts at the next shared start
              </p>
            )}

          {!stakeValidation.valid && stakeValidation.error && (
            <p className="text-xs font-medium text-red-500 dark:text-red-400">
              {stakeValidation.error}
            </p>
          )}

          {txFeedback.stage === 'failed' && txFeedback.message && (
            <p className="text-xs font-medium text-red-500 dark:text-red-400">
              {txFeedback.message}
            </p>
          )}

          {/* Auth / Network / Claim Action Strip when applicable */}
          {!authenticated ? (
            <button
              type="button"
              data-testid="fs-connect-button"
              onClick={() => {
                playTapSound();
                onConnectWallet();
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#22C55E] hover:bg-green-400 text-[#04150B] font-display font-black text-sm tracking-tight cursor-pointer transition-colors"
            >
              Sign in to play UP or DOWN
            </button>
          ) : isWrongNetwork ? (
            <button
              type="button"
              data-testid="fs-switch-network-button"
              onClick={() => void onSwitchNetwork()}
              className="w-full min-h-[44px] rounded-xl bg-[#EF4444] hover:bg-red-400 text-white font-display font-black text-sm tracking-tight cursor-pointer transition-colors"
            >
              Switch your wallet to Base
            </button>
          ) : currentRoundClaimable && round ? (
            <button
              type="button"
              data-testid="fs-claim-button"
              disabled={isBusy}
              onClick={() => void onClaim(round.id)}
              className="w-full min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-sm tracking-tight flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Claim winnings</span>
            </button>
          ) : null}

          {/* Live UP vs DOWN Pool Sentiment Bar */}
          {round && poolSplit.hasVolume && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-semibold tabular-nums">
                <span className="text-green-700 dark:text-green-400">
                  UP {poolSplit.upPct}%
                </span>
                {watchInfo && (
                  <span
                    className={
                      watchInfo.leadingSide === Side.Up
                        ? 'text-green-700 dark:text-green-400'
                        : watchInfo.leadingSide === Side.Down
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {watchInfo.leadingSide === Side.Up
                      ? `UP leading (${formatShortSignedUsd(watchInfo.priceDiffUsd)})`
                      : watchInfo.leadingSide === Side.Down
                        ? `DOWN leading (${formatShortSignedUsd(watchInfo.priceDiffUsd)})`
                        : 'Even at lock'}
                  </span>
                )}
                <span className="text-red-600 dark:text-red-400">
                  DOWN {poolSplit.downPct}%
                </span>
              </div>
              <div
                aria-hidden="true"
                className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden flex"
              >
                <div
                  style={{ width: `${poolSplit.upPct}%` }}
                  className="h-full bg-[#22C55E] transition-all duration-300"
                />
                <div
                  style={{ width: `${poolSplit.downPct}%` }}
                  className="h-full bg-[#EF4444] transition-all duration-300"
                />
              </div>
            </div>
          )}

          {/* Side-by-side UP & DOWN Direct Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="fs-bet-up-button"
              disabled={authenticated && !isWrongNetwork && !canBetUp}
              onClick={() => void handleSideBetClick(Side.Up)}
              className={`min-h-[54px] sm:min-h-[60px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 border transition-colors ${
                authenticated && !isWrongNetwork && !canBetUp
                  ? 'opacity-45 cursor-not-allowed bg-green-500/[0.06] border-green-500/20 text-green-700 dark:text-green-400'
                  : 'cursor-pointer bg-[#22C55E] hover:bg-green-400 border-green-500 text-[#04150B]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {isBusy && pendingBetSide === Side.Up ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.6] shrink-0" />
                )}
                <span className="font-display font-black text-base sm:text-lg tracking-tight">
                  {userAlreadySide === Side.Up ? 'Add UP' : 'UP'}
                </span>
              </div>

              <div className="flex flex-col items-end font-mono tabular-nums leading-tight">
                {!round ? (
                  <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                    --
                  </span>
                ) : upHasOppositeMoney && upPayoutDisplay !== null ? (
                  <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                    {`Win ~${formatDollarUsdc(upPayoutDisplay)}`}
                  </span>
                ) : (
                  <span className="text-[10px] sm:text-[11px] font-sans font-semibold text-right leading-tight max-w-[140px]">
                    Refund if no one bets the other side
                  </span>
                )}
                {round && round.upPool > 0n && (
                  <span className="text-[10px] opacity-75 whitespace-nowrap">
                    Pool {formatDollarUsdc(round.upPool)}
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              data-testid="fs-bet-down-button"
              disabled={authenticated && !isWrongNetwork && !canBetDown}
              onClick={() => void handleSideBetClick(Side.Down)}
              className={`min-h-[54px] sm:min-h-[60px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 border transition-colors ${
                authenticated && !isWrongNetwork && !canBetDown
                  ? 'opacity-45 cursor-not-allowed bg-red-500/[0.06] border-red-500/20 text-red-700 dark:text-red-400'
                  : 'cursor-pointer bg-[#EF4444] hover:bg-red-400 border-red-500 text-white'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {isBusy && pendingBetSide === Side.Down ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <ArrowDown className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.6] shrink-0" />
                )}
                <span className="font-display font-black text-base sm:text-lg tracking-tight">
                  {userAlreadySide === Side.Down ? 'Add DOWN' : 'DOWN'}
                </span>
              </div>

              <div className="flex flex-col items-end font-mono tabular-nums leading-tight">
                {!round ? (
                  <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                    --
                  </span>
                ) : downHasOppositeMoney && downPayoutDisplay !== null ? (
                  <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                    {`Win ~${formatDollarUsdc(downPayoutDisplay)}`}
                  </span>
                ) : (
                  <span className="text-[10px] sm:text-[11px] font-sans font-semibold text-right leading-tight max-w-[140px]">
                    Refund if no one bets the other side
                  </span>
                )}
                {round && round.downPool > 0n && (
                  <span className="text-[10px] opacity-80 whitespace-nowrap">
                    Pool {formatDollarUsdc(round.downPool)}
                  </span>
                )}
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
