import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { AssetSelectorBar } from './components/AssetSelectorBar';
import { BottomNav, type AppTab } from './components/BottomNav';
import { ChatFeed } from './components/ChatFeed';
import { ConnectModal } from './components/ConnectModal';
import { DesktopSidebar } from './components/DesktopSidebar';
import { GuidedTour } from './components/GuidedTour';
import { HistoryPage } from './components/HistoryPage';
import { PredockLogo } from './components/Logo';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PoolPriceChart } from './components/PoolPriceChart';
import { ProfilePage } from './components/ProfilePage';
import { RoundPanel } from './components/RoundPanel';
import { ToastBanner } from './components/ToastBanner';
import { TopBar } from './components/TopBar';
import { WalletModal } from './components/WalletModal';
import { WalletPage } from './components/WalletPage';
import { WinCelebrationModal } from './components/WinCelebrationModal';
import { useActivityFeed } from './hooks/useActivityFeed';
import { useAssetPoolPrices } from './hooks/useAssetPoolPrices';
import { AppProviders, useAuthWallet } from './hooks/useAuthWallet';
import { usePoolPriceChart } from './hooks/usePoolPriceChart';
import { usePredictionMarket, type TxFeedback } from './hooks/usePredictionMarket';
import { findAssetById, getConfiguredAssets } from './lib/assets';
import { Side, type RoundData, type RoundDuration } from './lib/constants';
import { summarizePoolPriceWindow } from './lib/poolChart';
import {
  isOnboardingCompleted,
  markOnboardingCompleted,
  shouldShowInitialOnboarding,
} from './lib/onboarding';
import {
  assetHasOpenRound,
  formatUsdc,
  mapContractError,
  selectRoundForDuration,
} from './lib/predictionMath';
import {
  isSoundEnabled,
  playBetConfirmedSound,
  playClaimSound,
  playGameEndMusic,
  playGameStartMusic,
  playSettlementSound,
  playTapSound,
  playWinHurraySound,
  setSoundEnabled,
  unlockAudio,
} from './lib/soundEffects';
import { insertActivityRow, isSupabaseConfigured } from './lib/supabase';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import { baseSepoliaClient } from './lib/wagmiConfig';
import {
  computeLivePositionPayoutUsdc,
  resolveActiveEntryMarker,
  saveRoundEntryMarker,
} from './lib/entryMarker';
import {
  isWinCelebrationEnabled,
  loadSeenWinIds,
  saveSeenWinIds,
  setWinCelebrationEnabled,
  shouldTriggerResultPopup,
  type SettlementResultKind,
} from './lib/winCelebration';

function getInitialQueryFlags(): { autostart: boolean; tour: boolean; demoBet: boolean } {
  if (typeof window === 'undefined') return { autostart: false, tour: false, demoBet: false };
  const params = new URLSearchParams(window.location.search);
  return {
    autostart: params.get('autostart') === '1',
    tour: params.get('tour') === '1',
    demoBet: params.get('demo_bet') === '1',
  };
}

interface PredockGameProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

function PredockGame({ theme, onToggleTheme }: PredockGameProps) {
  const {
    ready,
    authenticated,
    address,
    userEmail,
    isWrongNetwork,
    isAdmin,
    isPrivyConfigured,
    privyError,
    connectWithEmail,
    connectExternalWallet,
    disconnectWallet,
    switchToBaseSepolia,
    setupNoticeOpen,
    closeSetupNotice,
  } = useAuthWallet();

  const {
    rounds,
    positions,
    allowance,
    usdcBalance,
    ethBalance,
    priceAdapterAddress,
    loading: roundsLoading,
    positionsLoading,
    loadError,
    claimableRounds,
    refresh,
    fetchPriceAdapter,
    quotePayout,
    approveUsdc,
    submitBet,
    submitClaim,
  } = usePredictionMarket(address);

  const {
    rows: activityRows,
    loading: activityLoading,
    error: activityError,
    appendRow,
  } = useActivityFeed();

  const configuredAssets = useMemo(() => getConfiguredAssets(), []);
  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(
    () => configuredAssets[0]?.id ?? null,
  );
  const pinnedNonLiveIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (configuredAssets.length === 0 || rounds.length === 0) return;
    const firstLive = configuredAssets.find((a) => assetHasOpenRound(rounds, a.id));
    if (!firstLive) return;

    setSelectedAssetId((current) => {
      if (current !== null && assetHasOpenRound(rounds, current)) {
        return current;
      }
      if (current !== null && pinnedNonLiveIdRef.current === current) {
        return current;
      }
      return firstLive.id;
    });
  }, [configuredAssets, rounds]);

  const selectedAsset = useMemo(
    () => findAssetById(configuredAssets, selectedAssetId) ?? configuredAssets[0] ?? null,
    [configuredAssets, selectedAssetId],
  );

  const { pricesByAssetId, tokenMetaByPool } = useAssetPoolPrices(configuredAssets);
  const selectedSpotPrice = selectedAsset
    ? (pricesByAssetId[selectedAsset.id] ?? null)
    : null;
  const selectedTokenMeta = selectedAsset
    ? tokenMetaByPool[selectedAsset.pool.toLowerCase()]
    : undefined;

  const poolChart = usePoolPriceChart(
    selectedAsset,
    selectedSpotPrice,
    selectedTokenMeta,
  );

  const initialFlags = getInitialQueryFlags();
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() =>
    isOnboardingCompleted(),
  );
  const [manualOnboarding, setManualOnboarding] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(
    () => initialFlags.autostart && initialFlags.tour,
  );
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connectReason, setConnectReason] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const duration: RoundDuration = 60;
  const [adminOpen, setAdminOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [winPopupOn, setWinPopupOn] = useState(() => isWinCelebrationEnabled());
  const [resultModal, setResultModal] = useState<{
    round: RoundData;
    kind: SettlementResultKind;
  } | null>(null);
  const [txFeedback, setTxFeedback] = useState<TxFeedback>({ stage: 'idle' });
  const [mobileKeyboardOpen, setMobileKeyboardOpen] = useState(false);

  const wasAuthenticatedRef = useRef(authenticated);
  const seenWinIdsRef = useRef<Set<string>>(loadSeenWinIds(address));
  const audioUnlockedRef = useRef(false);
  const startedMusicRoundsRef = useRef<Set<string>>(new Set());
  const endedMusicRoundsRef = useRef<Set<string>>(new Set());
  const maxMobileViewportHRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerHeight : 844,
  );

  // Detect phone virtual keyboard opening so UP/DOWN buttons never fold or collapse
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkViewport = () => {
      const vw = window.innerWidth;
      if (vw >= 768) {
        setMobileKeyboardOpen(false);
        return;
      }
      const vh = window.visualViewport?.height ?? window.innerHeight;
      if (vh > maxMobileViewportHRef.current) {
        maxMobileViewportHRef.current = vh;
      }
      const baseline = Math.max(maxMobileViewportHRef.current, 600);
      const activeTag = document.activeElement?.tagName;
      const isInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      setMobileKeyboardOpen(isInputFocused && vh < baseline * 0.78);
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', checkViewport);
    window.addEventListener('resize', checkViewport);
    window.addEventListener('focusin', checkViewport);
    window.addEventListener('focusout', checkViewport);
    return () => {
      vv?.removeEventListener('resize', checkViewport);
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('focusin', checkViewport);
      window.removeEventListener('focusout', checkViewport);
    };
  }, []);

  // Auto-dismiss confirmed transaction toast after a brief celebration
  useEffect(() => {
    if (txFeedback.stage !== 'confirmed') return;
    const timer = window.setTimeout(() => {
      setTxFeedback((prev) => (prev.stage === 'confirmed' ? { stage: 'idle' } : prev));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [txFeedback.stage]);

  useEffect(() => {
    seenWinIdsRef.current = loadSeenWinIds(address);
    setResultModal(null);
  }, [address]);

  useEffect(() => {
    if (!authenticated || !address) return;
    if (!winPopupOn && !soundOn) return;

    const nowSec = Math.floor(Date.now() / 1000);
    for (const r of rounds) {
      const kind = shouldTriggerResultPopup(
        r,
        positions[r.id.toString()],
        seenWinIdsRef.current,
        nowSec,
        180,
      );
      if (!kind) continue;

      seenWinIdsRef.current.add(r.id.toString());
      saveSeenWinIds(address, seenWinIdsRef.current);

      if (soundOn) {
        if (kind === 'won') {
          playWinHurraySound();
        } else {
          playSettlementSound(false, kind === 'refund');
        }
        endedMusicRoundsRef.current.add(r.id.toString());
        playGameEndMusic(kind);
      }
      if (winPopupOn) {
        setResultModal({ round: r, kind });
      }
      break;
    }
  }, [authenticated, address, rounds, positions, winPopupOn, soundOn]);

  useEffect(() => {
    const unlock = () => {
      audioUnlockedRef.current = true;
      unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const prev = wasAuthenticatedRef.current;
    wasAuthenticatedRef.current = authenticated;

    if (authenticated && !prev) {
      markOnboardingCompleted();
      setOnboardingDone(true);
      setManualOnboarding(false);
      setConnectModalOpen(false);
      setConnectReason(null);
      setActiveTab('play');

      try {
        const key = `predock_tour_done_${(address ?? 'user').toLowerCase()}`;
        if (window.localStorage.getItem(key) !== '1') {
          setTourOpen(true);
        }
      } catch {
        setTourOpen(true);
      }
    }

    if (!authenticated && prev) {
      setActiveTab('play');
      setTourOpen(false);
    }
  }, [authenticated, address]);

  const finishTour = useCallback(() => {
    setTourOpen(false);
    try {
      const key = `predock_tour_done_${(address ?? 'user').toLowerCase()}`;
      window.localStorage.setItem(key, '1');
    } catch {
      // Ignore storage failure
    }
  }, [address]);

  const openConnectChooser = useCallback((reason?: string) => {
    setConnectReason(reason ?? null);
    setConnectModalOpen(true);
  }, []);

  const handleTabChange = useCallback(
    (tab: AppTab) => {
      if (!authenticated && tab !== 'play') {
        const label =
          tab === 'history'
            ? 'History'
            : tab === 'wallet'
              ? 'Wallet'
              : 'Profile';
        openConnectChooser(
          `Sign in with Privy or connect your wallet to open ${label}.`,
        );
        return;
      }
      setActiveTab(tab);
    },
    [authenticated, openConnectChooser],
  );

  const handleToggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) {
        playTapSound();
      }
      return next;
    });
  }, []);

  const handleToggleWinCelebration = useCallback(() => {
    setWinPopupOn((prev) => {
      const next = !prev;
      setWinCelebrationEnabled(next);
      return next;
    });
  }, []);

  const [entryVersion, setEntryVersion] = useState(0);
  const demoEntryTsRef = useRef<number | null>(null);
  if (initialFlags.demoBet && demoEntryTsRef.current === null && poolChart.livePrice) {
    demoEntryTsRef.current = Math.floor(Date.now() / 1000) - 18;
  }

  const activeRound = selectRoundForDuration(rounds, duration, selectedAsset?.id ?? null);
  const activePosition = activeRound
    ? positions[activeRound.id.toString()]
    : undefined;

  const activeEntryMarker = useMemo(
    () => {
      void entryVersion;
      return resolveActiveEntryMarker({
        walletAddress: address,
        round: activeRound,
        position: activePosition,
        livePrice: poolChart.livePrice,
        demoBetEnabled: initialFlags.demoBet,
        nowSec: demoEntryTsRef.current ? demoEntryTsRef.current + 18 : undefined,
      });
    },
    [
      entryVersion,
      address,
      activeRound,
      activePosition,
      poolChart.livePrice,
      initialFlags.demoBet,
    ],
  );


  // Trigger game start & end music on round lifecycle transitions
  const prevRoundPhaseRef = useRef<{ id: string; phase: number } | null>(null);
  useEffect(() => {
    if (!activeRound) return;
    const roundKey = activeRound.id.toString();
    const prev = prevRoundPhaseRef.current;

    if (soundOn && audioUnlockedRef.current && activeTab === 'play') {
      // Round started / opened for betting
      if (activeRound.phase === 0 && !startedMusicRoundsRef.current.has(roundKey)) {
        startedMusicRoundsRef.current.add(roundKey);
        playGameStartMusic();
      }

      // Round ended (transitioned into AwaitingSettlement or Final)
      if (
        prev &&
        prev.id === roundKey &&
        prev.phase !== activeRound.phase &&
        (activeRound.phase === 2 || activeRound.phase === 3) &&
        !endedMusicRoundsRef.current.has(roundKey)
      ) {
        endedMusicRoundsRef.current.add(roundKey);
        playGameEndMusic('neutral');
      }
    }

    prevRoundPhaseRef.current = { id: roundKey, phase: activeRound.phase };
  }, [activeRound?.id, activeRound?.phase, soundOn, activeTab]);

  const resetTxFeedback = useCallback(() => {
    setTxFeedback((prev) => (prev.stage === 'idle' ? prev : { stage: 'idle' }));
  }, []);

  const handlePlaceBet = useCallback(
    async (round: RoundData, side: number, amount: bigint) => {
      if (!address || amount <= 0n) return;
      try {
        if (allowance < amount) {
          setTxFeedback({
            stage: 'confirm_wallet',
            message: 'Confirm in wallet (approve USDC)',
          });
          const approveHash = await approveUsdc(amount);
          setTxFeedback({
            stage: 'pending',
            txHash: approveHash,
            message: 'Pending approval...',
          });
          await baseSepoliaClient.waitForTransactionReceipt({ hash: approveHash });
        }

        setTxFeedback({
          stage: 'confirm_wallet',
          message: 'Confirm in wallet',
        });
        const betHash = await submitBet(round.id, side, amount);
        setTxFeedback({
          stage: 'pending',
          txHash: betHash,
          message: 'Pending',
        });
        await baseSepoliaClient.waitForTransactionReceipt({ hash: betHash });

        setTxFeedback({
          stage: 'confirmed',
          txHash: betHash,
          message: 'Confirmed',
        });
        playBetConfirmedSound(side);
        audioUnlockedRef.current = true;
        if (soundOn && !startedMusicRoundsRef.current.has(round.id.toString())) {
          startedMusicRoundsRef.current.add(round.id.toString());
          playGameStartMusic();
        }

        const stakeNum = Number(formatUsdc(amount, 6));
        if (poolChart.livePrice && poolChart.livePrice > 0) {
          const updatedRound = {
            ...round,
            upPool: side === Side.Up ? round.upPool + amount : round.upPool,
            downPool: side === Side.Down ? round.downPool + amount : round.downPool,
          };
          saveRoundEntryMarker(address, {
            roundId: round.id.toString(),
            side,
            stakeUsdc: stakeNum,
            estimatedPayoutUsdc: computeLivePositionPayoutUsdc(updatedRound, side, amount),
            entryTimestampSec: Math.floor(Date.now() / 1000),
            entryPrice: poolChart.livePrice,
            lockTimeSec: Number(round.lockTime),
            endTimeSec: Number(round.endTime),
          });
          setEntryVersion((v) => v + 1);
        }

        const assetIdForBet = selectedAsset?.id ?? round.assetId;

        // Always reflect user's confirmed bet immediately in the live bets feed
        appendRow({
          id: betHash,
          wallet: address,
          round_id: Number(round.id),
          asset_id: assetIdForBet,
          side: side === Side.Up ? 'UP' : 'DOWN',
          amount: stakeNum,
          tx_hash: betHash,
          created_at: new Date().toISOString(),
        });

        if (isSupabaseConfigured && amount > 0n) {
          try {
            const inserted = await insertActivityRow({
              wallet: address,
              round_id: Number(round.id),
              asset_id: assetIdForBet,
              side: side === Side.Up ? 'UP' : 'DOWN',
              amount: stakeNum,
              tx_hash: betHash,
            });
            if (inserted) {
              appendRow(inserted);
            }
          } catch {
            // Chain transaction succeeded; do not mask confirmation on chat log error
          }
        }

        await refresh();
      } catch (err) {
        setTxFeedback({
          stage: 'failed',
          message: mapContractError(err),
        });
      }
    },
    [address, allowance, approveUsdc, submitBet, appendRow, refresh, poolChart.livePrice, selectedAsset?.id, soundOn],
  );

  const handleClaim = useCallback(
    async (roundId: bigint) => {
      try {
        setTxFeedback({
          stage: 'confirm_wallet',
          message: 'Confirm in wallet',
        });
        const claimHash = await submitClaim(roundId);
        setTxFeedback({
          stage: 'pending',
          txHash: claimHash,
          message: 'Pending',
        });
        await baseSepoliaClient.waitForTransactionReceipt({ hash: claimHash });

        setTxFeedback({
          stage: 'confirmed',
          txHash: claimHash,
          message: 'Confirmed',
        });
        playClaimSound();
        await refresh();
      } catch (err) {
        setTxFeedback({
          stage: 'failed',
          message: mapContractError(err),
        });
      }
    },
    [submitClaim, refresh],
  );

  const handleSwitchNetwork = useCallback(async () => {
    try {
      await switchToBaseSepolia();
      setTxFeedback({ stage: 'idle' });
    } catch (err) {
      setTxFeedback({
        stage: 'failed',
        message: mapContractError(err),
      });
    }
  }, [switchToBaseSepolia]);

  const persistOnboardingSeen = useCallback(() => {
    markOnboardingCompleted();
  }, []);

  const dismissOnboarding = useCallback(() => {
    markOnboardingCompleted();
    setOnboardingDone(true);
    setManualOnboarding(false);
    audioUnlockedRef.current = true;
    if (soundOn) {
      playGameStartMusic();
    }
  }, [soundOn]);

  const showInitialOnboarding = shouldShowInitialOnboarding({
    autostart: initialFlags.autostart,
    onboardingCompleted: onboardingDone,
    authenticated,
    authReady: ready,
  });

  const mustGateOnOnboarding = manualOnboarding || showInitialOnboarding;
  const waitingForAuthRestore = !ready && !initialFlags.autostart && !manualOnboarding;

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#F4F6F8] dark:bg-[#0B1117] text-slate-900 dark:text-slate-100">
      {waitingForAuthRestore ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <PredockLogo size={36} />
        </div>
      ) : mustGateOnOnboarding ? (
        <OnboardingScreen
          primaryAsset={configuredAssets[0] ?? null}
          authenticated={authenticated}
          isPrivyConfigured={isPrivyConfigured}
          privyError={privyError}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onContinueSignedIn={dismissOnboarding}
          onCompleteOnboarding={persistOnboardingSeen}
          onBrowseMarket={dismissOnboarding}
          onConnectEmail={connectWithEmail}
          onConnectExternalWallet={connectExternalWallet}
        />
      ) : (
        <>
          <TopBar
            address={address}
            authenticated={authenticated}
            isWrongNetwork={isWrongNetwork}
            isAdmin={isAdmin}
            soundEnabled={soundOn}
            theme={theme}
            onToggleSound={handleToggleSound}
            onToggleTheme={onToggleTheme}
            onConnectClick={() => openConnectChooser()}
            onWalletClick={() => handleTabChange('wallet')}
            onAdminClick={() => setAdminOpen(true)}
          />

          {!mobileKeyboardOpen && (
            <AssetSelectorBar
              assets={configuredAssets}
              selectedAssetId={selectedAsset?.id ?? null}
              pricesByAssetId={pricesByAssetId}
              rounds={rounds}
              onSelectAsset={(assetId) => {
                pinnedNonLiveIdRef.current = assetHasOpenRound(rounds, assetId)
                  ? null
                  : assetId;
                setSelectedAssetId(assetId);
                if (activeTab !== 'play') {
                  setActiveTab('play');
                }
              }}
            />
          )}

          <div className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto flex flex-col md:grid md:grid-cols-[176px_minmax(0,1fr)_224px] lg:grid-cols-[220px_minmax(0,1fr)_300px] xl:grid-cols-[250px_minmax(0,1fr)_360px] md:gap-3 lg:gap-4 md:p-3 lg:p-4 overflow-hidden">
            {/* Left Column (Desktop): Persistent Navigation & Market Snapshot */}
            <DesktopSidebar
              selectedAsset={selectedAsset}
              activeTab={activeTab}
              authenticated={authenticated}
              claimableCount={claimableRounds.length}
              usdcBalance={usdcBalance}
              activeRound={activeRound}
              livePrice={poolChart.livePrice}
              priceSummary={
                poolChart.secondTicks.length > 0
                  ? (summarizePoolPriceWindow(poolChart.secondTicks.slice(-60)) ?? poolChart.summary)
                  : poolChart.summary
              }
              onTabChange={handleTabChange}
              onConnectClick={() => openConnectChooser()}
              onStartTour={() => {
                setActiveTab('play');
                setTourOpen(true);
              }}
            />

            {/* Center Column: Main Game Arena or Active Tab */}
            <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden">
              {activeTab === 'play' && (
                <main
                  data-testid="play-arena"
                  className="flex-1 min-h-0 h-full w-full flex flex-col md:gap-3 overflow-y-auto overscroll-contain chat-scroll"
                >
                  <PoolPriceChart
                    assetTicker={selectedAsset?.ticker ?? ''}
                    points={poolChart.points}
                    secondTicks={poolChart.secondTicks}
                    summary={poolChart.summary}
                    livePrice={poolChart.livePrice}
                    lastTickDeltaUsd={poolChart.lastTickDeltaUsd}
                    lastTickAtMs={poolChart.lastTickAtMs}
                    momentum={poolChart.momentum}
                    loading={poolChart.loading}
                    error={poolChart.error}
                    entryMarker={activeEntryMarker}
                    soundEnabled={soundOn}
                  />

                  <RoundPanel
                    assetTicker={selectedAsset?.ticker ?? ''}
                    round={activeRound}
                    position={activePosition}
                    loading={roundsLoading}
                    authenticated={authenticated}
                    isWrongNetwork={isWrongNetwork}
                    allowance={allowance}
                    txFeedback={txFeedback}
                    onResetTxFeedback={resetTxFeedback}
                    onQuotePayout={quotePayout}
                    onConnectWallet={() => openConnectChooser()}
                    onSwitchNetwork={handleSwitchNetwork}
                    onPlaceBet={handlePlaceBet}
                    onClaim={handleClaim}
                  />
                </main>
              )}

              {authenticated && activeTab === 'history' && (
                <HistoryPage
                  assets={configuredAssets}
                  rounds={rounds}
                  positions={positions}
                  loading={roundsLoading || positionsLoading}
                  onRefresh={refresh}
                  onClaim={handleClaim}
                />
              )}

              {authenticated && activeTab === 'wallet' && (
                <WalletPage
                  assets={configuredAssets}
                  authenticated={authenticated}
                  address={address}
                  isWrongNetwork={isWrongNetwork}
                  isPrivyConfigured={isPrivyConfigured}
                  privyError={privyError}
                  usdcBalance={usdcBalance}
                  ethBalance={ethBalance}
                  allowance={allowance}
                  rounds={rounds}
                  positions={positions}
                  activityRows={activityRows}
                  claimableRounds={claimableRounds}
                  onConnect={() => openConnectChooser()}
                  onDisconnect={disconnectWallet}
                  onSwitchNetwork={handleSwitchNetwork}
                  onRefresh={refresh}
                  onClaim={handleClaim}
                />
              )}

              {authenticated && activeTab === 'profile' && (
                <ProfilePage
                  assets={configuredAssets}
                  authenticated={authenticated}
                  address={address}
                  userEmail={userEmail}
                  isAdmin={isAdmin}
                  rounds={rounds}
                  positions={positions}
                  soundEnabled={soundOn}
                  winCelebrationEnabled={winPopupOn}
                  theme={theme}
                  onToggleSound={handleToggleSound}
                  onToggleWinCelebration={handleToggleWinCelebration}
                  onToggleTheme={onToggleTheme}
                  onConnect={() => openConnectChooser()}
                  onClaim={handleClaim}
                  onOpenAdmin={() => setAdminOpen(true)}
                  onShowOnboarding={() => setManualOnboarding(true)}
                  onStartTour={() => {
                    setActiveTab('play');
                    setTourOpen(true);
                  }}
                />
              )}
            </div>

            {/* Right Column (Desktop full height) / Mobile Accordion Dock */}
            <ChatFeed
              assetTicker={selectedAsset?.ticker}
              rows={activityRows}
              activeRound={activeRound}
              activePosition={activePosition}
              entryMarker={activeEntryMarker}
              userAddress={address}
              loading={activityLoading || (roundsLoading && rounds.length === 0)}
              error={activityError}
              showMobileAccordion={activeTab === 'play' && !mobileKeyboardOpen}
            />
          </div>

          <ToastBanner
            txFeedback={txFeedback}
            isWrongNetwork={isWrongNetwork}
            loadError={loadError}
            onDismiss={resetTxFeedback}
            onSwitchNetwork={handleSwitchNetwork}
          />

          {!mobileKeyboardOpen && (
            <BottomNav
              activeTab={activeTab}
              authenticated={authenticated}
              onTabChange={handleTabChange}
              claimableCount={claimableRounds.length}
            />
          )}

          <GuidedTour open={tourOpen} onFinish={finishTour} />

          {isAdmin && (
            <AdminModal
              open={adminOpen}
              onClose={() => setAdminOpen(false)}
              priceAdapterAddress={priceAdapterAddress}
              rounds={rounds}
              onLoadAdapter={fetchPriceAdapter}
            />
          )}
        </>
      )}

      <ConnectModal
        open={connectModalOpen}
        reason={connectReason}
        isPrivyConfigured={isPrivyConfigured}
        privyError={privyError}
        onClose={() => {
          setConnectModalOpen(false);
          setConnectReason(null);
        }}
        onConnectEmail={connectWithEmail}
        onConnectExternalWallet={connectExternalWallet}
      />

      <WalletModal
        open={walletOpen || setupNoticeOpen}
        onClose={() => {
          setWalletOpen(false);
          closeSetupNotice();
        }}
        address={address}
        usdcBalance={usdcBalance}
        isPrivyConfigured={isPrivyConfigured}
        onDisconnect={disconnectWallet}
      />

      <WinCelebrationModal
        round={winPopupOn ? (resultModal?.round ?? null) : null}
        resultKind={winPopupOn ? (resultModal?.kind ?? null) : null}
        position={
          resultModal ? positions[resultModal.round.id.toString()] : undefined
        }
        onClaim={handleClaim}
        onClose={() => setResultModal(null)}
        onDisablePopup={() => {
          setWinPopupOn(false);
          setWinCelebrationEnabled(false);
          setResultModal(null);
        }}
      />
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    playTapSound();
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <AppProviders theme={theme}>
      <PredockGame theme={theme} onToggleTheme={handleToggleTheme} />
    </AppProviders>
  );
}
