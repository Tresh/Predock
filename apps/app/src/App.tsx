import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { AssetSelectorBar } from './components/AssetSelectorBar';
import { BottomNav, type AppTab } from './components/BottomNav';
import { ChartFullscreenModal } from './components/ChartFullscreenModal';
import { ChatFeed } from './components/ChatFeed';
import { ConnectModal, type AuthModalTab } from './components/ConnectModal';
import { DesktopSidebar } from './components/DesktopSidebar';
import { GuidedTour } from './components/GuidedTour';
import { PredockLogo } from '@predock/brand';
import { HistoryPage } from './components/HistoryPage';
import { LegalPage, type LegalPageType } from './components/LegalPage';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PoolPriceChart } from './components/PoolPriceChart';
import { ProfilePage } from './components/ProfilePage';
import { RiskEligibilityModal } from './components/RiskEligibilityModal';
import { RoundPanel } from './components/RoundPanel';
import { ToastBanner } from './components/ToastBanner';
import { TopBar } from './components/TopBar';
import { WalletModal } from './components/WalletModal';
import { WalletPage } from './components/WalletPage';
import { WinCelebrationModal } from './components/WinCelebrationModal';
import { useActivityFeed } from './hooks/useActivityFeed';
import { useAssetPoolPrices } from './hooks/useAssetPoolPrices';
import { AppProviders, useAuthWallet } from './hooks/useAuthWallet';
import { useCountryGate } from './hooks/useCountryGate';
import { usePoolPriceChart } from './hooks/usePoolPriceChart';
import { usePredictionMarket, type TxFeedback } from './hooks/usePredictionMarket';
import { useWalletActivity } from './hooks/useWalletActivity';
import { useWorkerWake } from './hooks/useWorkerWake';
import { findAssetById, getConfiguredAssets } from './lib/assets';
import {
  IS_MARKET_CONFIGURED,
  Side,
  type RoundData,
  type RoundDuration,
} from './lib/constants';
import { summarizePoolPriceWindow } from './lib/poolChart';
import {
  isOnboardingCompleted,
  isTourCompleted,
  markOnboardingCompleted,
  markTourCompleted,
  shouldAutoOpenTour,
  shouldShowInitialOnboarding,
} from './lib/onboarding';
import {
  assetHasOpenRound,
  formatUsdc,
  getNextSharedStartTimestamp,
  mapContractError,
  selectRoundForDuration,
  validateStake,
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
import { postConfirmedBet } from './lib/activityApi';
import {
  getInitialChartDisplayMetric,
  type ChartDisplayMetric,
} from './lib/chartPreferences';
import {
  applyTheme,
  getInitialTheme,
  getSystemPrefersDark,
  resolveEffectiveTheme,
  subscribeSystemThemeChange,
  type ThemePreference,
} from './lib/theme';
import { baseMainnetClient } from './lib/wagmiConfig';
import {
  computeLivePositionPayoutUsdc,
  resolveActiveEntryMarker,
  resolveRoundLockReference,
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
  theme: ThemePreference;
  chartMetric: ChartDisplayMetric;
  onChangeTheme: (next: ThemePreference) => void;
}

function PredockGame({
  theme,
  chartMetric,
  onChangeTheme,
}: PredockGameProps) {
  const {
    ready,
    authenticated,
    address,
    userEmail,
    isWrongNetwork,
    isAdmin,
    isPrivyConfigured,
    walletCreating,
    privyError,
    sendEmailCode,
    verifyEmailCode,
    ensureWallet,
    connectInjectedWallet,
    connectWalletConnectFallback,
    disconnectWallet,
    switchToBase,
    setupNoticeOpen,
    closeSetupNotice,
  } = useAuthWallet();

  const countryGate = useCountryGate();
  const configuredAssets = useMemo(() => getConfiguredAssets(), []);

  const {
    rounds,
    positions,
    allowance,
    usdcBalance,
    ethBalance,
    roundCap,
    assetConfigs,
    priceAdapterAddress,
    loading: roundsLoading,
    positionsLoading,
    loadError,
    claimableRounds,
    refresh,
    fetchPriceAdapter,
    quotePayout,
    readFreshAllowance,
    approveUsdc,
    submitBet,
    submitClaim,
  } = usePredictionMarket(address, configuredAssets);

  const {
    rows: activityRows,
    loading: activityLoading,
    error: activityError,
    appendRow,
  } = useActivityFeed();

  const walletActivity = useWalletActivity(address);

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

  const {
    pricesByAssetId,
    tokenMetaByPool,
    marketStatsByAssetId,
  } = useAssetPoolPrices(configuredAssets);
  const selectedSpotPrice = selectedAsset
    ? (pricesByAssetId[selectedAsset.id] ?? null)
    : null;
  const selectedTokenMeta = selectedAsset
    ? tokenMetaByPool[selectedAsset.pool.toLowerCase()]
    : undefined;
  const selectedMarketStats = selectedAsset
    ? (marketStatsByAssetId[selectedAsset.id] ?? null)
    : null;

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
  const [connectTab, setConnectTab] = useState<AuthModalTab>('email');
  const [connectReason, setConnectReason] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const duration: RoundDuration = 60;
  const [adminOpen, setAdminOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [chartFullscreenOpen, setChartFullscreenOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [winPopupOn, setWinPopupOn] = useState(() => isWinCelebrationEnabled());
  const [resultModal, setResultModal] = useState<{
    round: RoundData;
    kind: SettlementResultKind;
  } | null>(null);
  const [txFeedback, setTxFeedback] = useState<TxFeedback>({ stage: 'idle' });
  const [mobileKeyboardOpen, setMobileKeyboardOpen] = useState(false);

  // Session-only confirmation (stored strictly in memory so a refresh asks again)
  const [riskConfirmed, setRiskConfirmed] = useState(false);
  const [riskModalOpen, setRiskModalOpen] = useState(false);
  const [pendingBet, setPendingBet] = useState<{
    round: RoundData;
    side: number;
    amount: bigint;
  } | null>(null);
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);

  const showInitialOnboarding = shouldShowInitialOnboarding({
    autostart: initialFlags.autostart,
    onboardingCompleted: onboardingDone,
    authenticated,
    authReady: ready,
  });
  const mustGateOnOnboarding = manualOnboarding || showInitialOnboarding;
  const waitingForAuthRestore =
    (!ready || countryGate.checking) && !initialFlags.autostart && !manualOnboarding;
  const playWakeEnabled =
    activeTab === 'play' &&
    !waitingForAuthRestore &&
    !mustGateOnOnboarding &&
    !countryGate.blocked &&
    legalPage === null;

  const { wakeStatus, waitingTimedOut, wakeAfterBet, retryWake } = useWorkerWake({
    assetId: selectedAsset?.id ?? null,
    enabled: playWakeEnabled,
    rounds,
  });

  const handleRetryWake = useCallback(() => {
    void retryWake(selectedAsset?.id ?? null);
    void refresh();
  }, [retryWake, selectedAsset?.id, refresh]);

  const wasAuthenticatedRef = useRef(authenticated);
  const wasSignedInWithWalletRef = useRef(Boolean(authenticated && address));
  const hasAutoPromptedTourRef = useRef(false);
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
    const prevAuth = wasAuthenticatedRef.current;
    wasAuthenticatedRef.current = authenticated;

    const hasWalletNow = Boolean(authenticated && address);
    const prevWithWallet = wasSignedInWithWalletRef.current;
    wasSignedInWithWalletRef.current = hasWalletNow;

    if (authenticated && !prevAuth) {
      markOnboardingCompleted();
      setOnboardingDone(true);
      setManualOnboarding(false);
      setActiveTab('play');
    }

    if (hasWalletNow && !prevWithWallet) {
      setConnectModalOpen(false);
      setConnectReason(null);

      const tourCompleted = isTourCompleted(address);
      if (
        shouldAutoOpenTour({
          authenticated: hasWalletNow,
          wasAuthenticated: prevWithWallet,
          tourCompleted,
          alreadyPromptedThisSession: hasAutoPromptedTourRef.current,
        })
      ) {
        hasAutoPromptedTourRef.current = true;
        setTourOpen(true);
      }
    }

    if (!authenticated && prevAuth) {
      setActiveTab('play');
      setTourOpen(false);
    }
  }, [authenticated, address]);

  const finishTour = useCallback(() => {
    hasAutoPromptedTourRef.current = true;
    setTourOpen(false);
    markTourCompleted(address);
  }, [address]);

  const openConnectChooser = useCallback((reason?: string, tab: AuthModalTab = 'email') => {
    setConnectTab(tab);
    setConnectReason(reason ?? null);
    setConnectModalOpen(true);
  }, []);

  const handleTabChange = useCallback(
    (tab: AppTab) => {
      if (!authenticated && tab !== 'play' && tab !== 'profile') {
        const label = tab === 'history' ? 'History' : 'Wallet';
        openConnectChooser(
          `Sign in or connect your wallet to open ${label}.`,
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

  useEffect(() => {
    if (!playWakeEnabled || !IS_MARKET_CONFIGURED) return;
    if (activeRound && (activeRound.phase === 0 || activeRound.phase === 1)) {
      const nowSec = Math.floor(Date.now() / 1000);
      const targetSec =
        activeRound.phase === 0
          ? Number(activeRound.lockTime)
          : Number(activeRound.endTime);
      const msUntilTransition = (targetSec - nowSec) * 1000 + 1500;
      if (msUntilTransition <= 0 || msUntilTransition > 130_000) return;
      const timer = window.setTimeout(() => {
        void refresh();
      }, msUntilTransition);
      return () => window.clearTimeout(timer);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const nextStartSec = getNextSharedStartTimestamp(nowSec);
    const delayMs = Math.max(1500, (nextStartSec - nowSec) * 1000 + 2500);
    const timer = window.setTimeout(() => {
      void refresh();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [playWakeEnabled, activeRound?.id, activeRound?.phase, activeRound?.lockTime, activeRound?.endTime, refresh]);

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

  const activeRoundWatch = useMemo(
    () =>
      activeEntryMarker
        ? null
        : resolveRoundLockReference({
            round: activeRound,
            livePrice: poolChart.livePrice,
            points: poolChart.points,
            secondTicks: poolChart.secondTicks,
          }),
    [
      activeEntryMarker,
      activeRound,
      poolChart.livePrice,
      poolChart.points,
      poolChart.secondTicks,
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

  const executeBet = useCallback(
    async (round: RoundData, side: number, amount: bigint) => {
      if (!address || amount <= 0n) return;
      if (!IS_MARKET_CONFIGURED) {
        setTxFeedback({
          stage: 'failed',
          message: 'Market contract address is not configured.',
        });
        return;
      }

      const existingPos = positions[round.id.toString()];
      const assetCfg = assetConfigs[round.assetId];
      const validation = validateStake(amount, existingPos?.amount ?? 0n, {
        minStake: assetCfg?.minStake,
        maxStake: assetCfg?.maxStake,
        roundCap,
        currentPot: round.upPool + round.downPool,
      });

      if (!validation.valid) {
        setTxFeedback({
          stage: 'failed',
          message:
            validation.error ||
            'Your stake is outside the allowed range (1 USDC max per bet).',
        });
        return;
      }

      try {
        setTxFeedback({
          stage: 'pending',
          message: 'Checking wallet setup...',
        });
        const currentAllowance = await readFreshAllowance();

        if (currentAllowance < amount) {
          setTxFeedback({
            stage: 'confirm_wallet',
            message: 'Setting up your first bet, one moment',
          });
          const setupHash = await approveUsdc();
          setTxFeedback({
            stage: 'pending',
            txHash: setupHash,
            message: 'Setting up your first bet, one moment',
          });
          await baseMainnetClient.waitForTransactionReceipt({ hash: setupHash });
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
        await baseMainnetClient.waitForTransactionReceipt({ hash: betHash });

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
        void wakeAfterBet(assetIdForBet);

        const confirmedAmountStr = formatUsdc(amount, 6);
        const optimisticRow = {
          id: betHash,
          wallet: address,
          round_id: Number(round.id),
          asset_id: assetIdForBet,
          side: (side === Side.Up ? 'UP' : 'DOWN') as 'UP' | 'DOWN',
          amount: stakeNum,
          tx_hash: betHash,
          created_at: new Date().toISOString(),
        };

        // Always reflect user's confirmed bet immediately in the live feed & wallet history
        appendRow(optimisticRow);
        walletActivity.prependRow(optimisticRow);

        if (amount > 0n) {
          const payload = {
            wallet: address,
            assetId: assetIdForBet,
            roundId: Number(round.id),
            side: (side === Side.Up ? 'UP' : 'DOWN') as 'UP' | 'DOWN',
            amount: confirmedAmountStr,
            txHash: betHash,
          };
          for (let attempt = 0; attempt < 2; attempt += 1) {
            try {
              const inserted = await postConfirmedBet(payload);
              if (inserted) {
                appendRow(inserted);
                walletActivity.prependRow(inserted);
              }
              break;
            } catch (activityErr) {
              if (attempt === 0) {
                await new Promise((resolve) => setTimeout(resolve, 1200));
                continue;
              }
              console.warn('[PREDOCK] Failed to record bet activity:', activityErr);
            }
          }
        }

        await Promise.all([refresh(), walletActivity.refresh()]);
      } catch (err) {
        setTxFeedback({
          stage: 'failed',
          message: mapContractError(err),
        });
      }
    },
    [
      address,
      positions,
      assetConfigs,
      roundCap,
      readFreshAllowance,
      approveUsdc,
      submitBet,
      appendRow,
      walletActivity,
      refresh,
      poolChart.livePrice,
      selectedAsset?.id,
      soundOn,
      wakeAfterBet,
    ],
  );

  const handlePlaceBet = useCallback(
    async (round: RoundData, side: number, amount: bigint) => {
      if (amount <= 0n) return;
      if (!address) {
        openConnectChooser('Finish setting up your Base wallet to play.');
        return;
      }
      if (!riskConfirmed) {
        setPendingBet({ round, side, amount });
        setRiskModalOpen(true);
        return;
      }
      await executeBet(round, side, amount);
    },
    [address, openConnectChooser, riskConfirmed, executeBet],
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
        await baseMainnetClient.waitForTransactionReceipt({ hash: claimHash });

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
      await switchToBase();
      setTxFeedback({ stage: 'idle' });
    } catch (err) {
      setTxFeedback({
        stage: 'failed',
        message: mapContractError(err),
      });
    }
  }, [switchToBase]);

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

  if (countryGate.blocked) {
    return (
      <div className="h-full w-full overflow-hidden flex flex-col bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100">
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-sm rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] p-6 flex flex-col items-center gap-3 shadow-sm">
            <PredockLogo size={32} />
            <h1
              data-testid="country-blocked-message"
              className="font-display font-black text-lg text-slate-900 dark:text-white"
            >
              This app is not available in your country
            </h1>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden flex flex-col bg-[#F4F6F8] dark:bg-[#08090A] text-slate-900 dark:text-slate-100">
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
          onContinueSignedIn={dismissOnboarding}
          onCompleteOnboarding={persistOnboardingSeen}
          onBrowseMarket={dismissOnboarding}
          onConnectEmail={() => openConnectChooser(undefined, 'email')}
          onConnectExternalWallet={() => openConnectChooser(undefined, 'wallet')}
        />
      ) : (
        <>
          <TopBar
            address={address}
            authenticated={authenticated}
            walletCreating={walletCreating}
            isWrongNetwork={isWrongNetwork}
            isAdmin={isAdmin}
            onConnectClick={() => openConnectChooser()}
            onWalletClick={() => handleTabChange('wallet')}
            onAdminClick={() => setAdminOpen(true)}
          />

          {legalPage ? (
            <LegalPage
              page={legalPage}
              onBack={() => setLegalPage(null)}
              onSwitchPage={(p) => setLegalPage(p)}
            />
          ) : (
            <>
              {!mobileKeyboardOpen && (
                <AssetSelectorBar
                  assets={configuredAssets}
                  selectedAssetId={selectedAsset?.id ?? null}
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

              <div className="flex-1 min-h-0 md:max-h-[780px] w-full max-w-[1440px] mx-auto flex flex-col md:grid md:grid-cols-[184px_minmax(0,1fr)_240px] lg:grid-cols-[220px_minmax(0,1fr)_300px] xl:grid-cols-[250px_minmax(0,1fr)_360px] md:gap-3 lg:gap-4 md:p-3 lg:p-4 overflow-hidden">
                {/* Left Column (Desktop): Persistent Navigation & Market Snapshot */}
                <DesktopSidebar
                  selectedAsset={selectedAsset}
                  activeTab={activeTab}
                  authenticated={authenticated}
                  claimableCount={claimableRounds.length}
                  usdcBalance={usdcBalance}
                  activeRound={activeRound}
                  onTabChange={handleTabChange}
                  livePrice={poolChart.livePrice}
                  marketStats={selectedMarketStats}
                  priceSummary={
                    poolChart.secondTicks.length > 0
                      ? (summarizePoolPriceWindow(poolChart.secondTicks.slice(-60)) ?? poolChart.summary)
                      : poolChart.summary
                  }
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
                      className="flex-1 min-h-0 h-full w-full px-3 pb-2 md:px-0 md:pb-0 flex flex-col gap-2 md:gap-3 overflow-y-auto overflow-x-hidden overscroll-contain chat-scroll"
                    >
                      <PoolPriceChart
                        assetTicker={selectedAsset?.ticker ?? ''}
                        poolAddress={selectedAsset?.pool ?? null}
                        points={poolChart.points}
                        secondTicks={poolChart.secondTicks}
                        summary={poolChart.summary}
                        livePrice={poolChart.livePrice}
                        marketStats={selectedMarketStats}
                        displayMetric={chartMetric}
                        lastTickDeltaUsd={poolChart.lastTickDeltaUsd}
                        lastTickAtMs={poolChart.lastTickAtMs}
                        loading={poolChart.loading}
                        error={poolChart.error}
                        entryMarker={activeEntryMarker}
                        roundWatch={activeRoundWatch}
                        soundEnabled={soundOn}
                        onOpenFullscreen={() => setChartFullscreenOpen(true)}
                      />

                      <RoundPanel
                        assetTicker={selectedAsset?.ticker ?? ''}
                        round={activeRound}
                        position={activePosition}
                        roundCap={roundCap}
                        assetConfig={
                          selectedAsset
                            ? assetConfigs[selectedAsset.id]
                            : activeRound
                              ? assetConfigs[activeRound.assetId]
                              : undefined
                        }
                        roundWatch={activeRoundWatch}
                        livePrice={poolChart.livePrice}
                        loading={roundsLoading}
                        wakeStatus={wakeStatus}
                        waitingTimedOut={waitingTimedOut}
                        authenticated={authenticated}
                        isWrongNetwork={isWrongNetwork}
                        txFeedback={txFeedback}
                        infoOpen={infoOpen}
                        onInfoOpenChange={setInfoOpen}
                        onRetryWake={handleRetryWake}
                        onResetTxFeedback={resetTxFeedback}
                        onQuotePayout={quotePayout}
                        onConnectWallet={() => openConnectChooser()}
                        onSwitchNetwork={handleSwitchNetwork}
                        onPlaceBet={handlePlaceBet}
                        onClaim={handleClaim}
                      />

                      <ChatFeed
                        mode="inline"
                        assetTicker={selectedAsset?.ticker}
                        rows={activityRows}
                        activeRound={activeRound}
                        activePosition={activePosition}
                        entryMarker={activeEntryMarker}
                        userAddress={address}
                        loading={activityLoading || (roundsLoading && rounds.length === 0)}
                        error={activityError}
                        showMobileAccordion={!mobileKeyboardOpen}
                        onOpenInfo={() => setInfoOpen(true)}
                      />
                    </main>
                  )}

                  {authenticated && activeTab === 'history' && (
                    <HistoryPage
                      assets={configuredAssets}
                      address={address}
                      rounds={rounds}
                      positions={positions}
                      walletActivityRows={walletActivity.rows}
                      hasMore={walletActivity.hasMore}
                      loading={roundsLoading || positionsLoading || walletActivity.loading}
                      loadingMore={walletActivity.loadingMore}
                      error={walletActivity.error}
                      onLoadMore={walletActivity.loadMore}
                      onRefresh={async () => {
                        await Promise.all([refresh(), walletActivity.refresh()]);
                      }}
                      onClaim={handleClaim}
                    />
                  )}

                  {authenticated && activeTab === 'wallet' && (
                    <WalletPage
                      assets={configuredAssets}
                      authenticated={authenticated}
                      address={address}
                      walletCreating={walletCreating}
                      isWrongNetwork={isWrongNetwork}
                      isPrivyConfigured={isPrivyConfigured}
                      privyError={privyError}
                      usdcBalance={usdcBalance}
                      ethBalance={ethBalance}
                      allowance={allowance}
                      rounds={rounds}
                      positions={positions}
                      positionsReady={!positionsLoading}
                      activityRows={walletActivity.rows}
                      hasMoreHistory={walletActivity.hasMore}
                      loadingMoreHistory={walletActivity.loadingMore}
                      claimableRounds={claimableRounds}
                      onLoadMoreHistory={walletActivity.loadMore}
                      onConnect={() => openConnectChooser()}
                      onDisconnect={disconnectWallet}
                      onSwitchNetwork={handleSwitchNetwork}
                      onRefresh={async () => {
                        await Promise.all([refresh(), walletActivity.refresh()]);
                      }}
                      onClaim={handleClaim}
                    />
                  )}

                  {activeTab === 'profile' && (
                    <ProfilePage
                      assets={configuredAssets}
                      authenticated={authenticated}
                      address={address}
                      userEmail={userEmail}
                      isAdmin={isAdmin}
                      rounds={rounds}
                      positions={positions}
                      walletActivityRows={walletActivity.rows}
                      soundEnabled={soundOn}
                      winCelebrationEnabled={winPopupOn}
                      theme={theme}
                      onToggleSound={handleToggleSound}
                      onToggleWinCelebration={handleToggleWinCelebration}
                      onChangeTheme={onChangeTheme}
                      onConnect={() => openConnectChooser()}
                      onDisconnect={disconnectWallet}
                      onNavigateHistory={() => handleTabChange('history')}
                      onOpenAdmin={() => setAdminOpen(true)}
                      onShowOnboarding={() => setManualOnboarding(true)}
                      onStartTour={() => {
                        setActiveTab('play');
                        setTourOpen(true);
                      }}
                      onOpenLegal={(page) => setLegalPage(page)}
                    />
                  )}
                </div>

                {/* Right Column (Desktop full height) */}
                <ChatFeed
                  mode="sidebar"
                  assetTicker={selectedAsset?.ticker}
                  rows={activityRows}
                  activeRound={activeRound}
                  activePosition={activePosition}
                  entryMarker={activeEntryMarker}
                  userAddress={address}
                  loading={activityLoading || (roundsLoading && rounds.length === 0)}
                  error={activityError}
                  onOpenInfo={() => setInfoOpen(true)}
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

              <GuidedTour
                open={tourOpen && !riskModalOpen}
                onFinish={finishTour}
              />
            </>
          )}

          {isAdmin && (
            <AdminModal
              open={adminOpen}
              onClose={() => setAdminOpen(false)}
              priceAdapterAddress={priceAdapterAddress}
              rounds={rounds}
              onLoadAdapter={fetchPriceAdapter}
            />
          )}

          <ChartFullscreenModal
            open={chartFullscreenOpen && activeTab === 'play' && legalPage === null}
            onClose={() => setChartFullscreenOpen(false)}
            assetTicker={selectedAsset?.ticker ?? ''}
            assets={configuredAssets}
            selectedAssetId={selectedAsset?.id ?? null}
            rounds={rounds}
            onSelectAsset={(assetId) => {
              pinnedNonLiveIdRef.current = assetHasOpenRound(rounds, assetId)
                ? null
                : assetId;
              setSelectedAssetId(assetId);
            }}
            poolAddress={selectedAsset?.pool ?? null}
            points={poolChart.points}
            secondTicks={poolChart.secondTicks}
            summary={poolChart.summary}
            livePrice={poolChart.livePrice}
            marketStats={selectedMarketStats}
            loading={poolChart.loading}
            error={poolChart.error}
            entryMarker={activeEntryMarker}
            roundWatch={activeRoundWatch}
            round={activeRound}
            position={activePosition}
            roundCap={roundCap}
            assetConfig={
              selectedAsset
                ? assetConfigs[selectedAsset.id]
                : activeRound
                  ? assetConfigs[activeRound.assetId]
                  : undefined
            }
            wakeStatus={wakeStatus}
            waitingTimedOut={waitingTimedOut}
            authenticated={authenticated}
            isWrongNetwork={isWrongNetwork}
            txFeedback={txFeedback}
            onRetryWake={handleRetryWake}
            onResetTxFeedback={resetTxFeedback}
            onConnectWallet={() => openConnectChooser()}
            onSwitchNetwork={handleSwitchNetwork}
            onPlaceBet={handlePlaceBet}
            onClaim={handleClaim}
          />
        </>
      )}

      <RiskEligibilityModal
        open={riskModalOpen}
        hidden={legalPage !== null}
        onContinue={() => {
          setRiskConfirmed(true);
          setRiskModalOpen(false);
          const nextBet = pendingBet;
          setPendingBet(null);
          if (nextBet) {
            void executeBet(nextBet.round, nextBet.side, nextBet.amount);
          }
        }}
        onCancel={() => {
          setRiskModalOpen(false);
          setPendingBet(null);
        }}
        onOpenLegal={(page) => setLegalPage(page)}
      />

      <ConnectModal
        open={connectModalOpen}
        initialTab={connectTab}
        reason={connectReason}
        authenticated={authenticated}
        hasWallet={Boolean(address)}
        walletCreating={walletCreating}
        userEmail={userEmail}
        isPrivyConfigured={isPrivyConfigured}
        privyError={privyError}
        onClose={() => {
          setConnectModalOpen(false);
          setConnectReason(null);
        }}
        onSendEmailCode={sendEmailCode}
        onVerifyEmailCode={verifyEmailCode}
        onEnsureWallet={ensureWallet}
        onDisconnect={disconnectWallet}
        onConnectInjectedWallet={connectInjectedWallet}
        onOpenWalletConnectFallback={connectWalletConnectFallback}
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
        assets={configuredAssets}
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
  const [theme, setTheme] = useState<ThemePreference>(() => getInitialTheme());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemPrefersDark(),
  );
  const [chartMetric] = useState<ChartDisplayMetric>(() =>
    getInitialChartDisplayMetric(),
  );

  const resolvedTheme = resolveEffectiveTheme(theme, systemPrefersDark);

  useEffect(() => {
    return subscribeSystemThemeChange(setSystemPrefersDark);
  }, []);

  useEffect(() => {
    applyTheme(theme, systemPrefersDark);
  }, [theme, systemPrefersDark]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.add('app-shell');
  }, []);

  const handleChangeTheme = useCallback((nextTheme: ThemePreference) => {
    playTapSound();
    setTheme(nextTheme);
  }, []);

  return (
    <AppProviders theme={resolvedTheme}>
      <PredockGame
        theme={theme}
        chartMetric={chartMetric}
        onChangeTheme={handleChangeTheme}
      />
    </AppProviders>
  );
}
