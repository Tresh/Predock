import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { BottomNav, type AppTab } from './components/BottomNav';
import { ChatFeed } from './components/ChatFeed';
import { ConnectModal } from './components/ConnectModal';
import { GuidedTour } from './components/GuidedTour';
import { HistoryPage } from './components/HistoryPage';
import { PredockLogo } from './components/Logo';
import { MarketBanner } from './components/MarketBanner';
import { OnboardingScreen } from './components/OnboardingScreen';
import { PoolPriceChart } from './components/PoolPriceChart';
import { ProfilePage } from './components/ProfilePage';
import { RoundPanel } from './components/RoundPanel';
import { TopBar } from './components/TopBar';
import { WalletModal } from './components/WalletModal';
import { WalletPage } from './components/WalletPage';
import { WinCelebrationModal } from './components/WinCelebrationModal';
import { useActivityFeed } from './hooks/useActivityFeed';
import { AppProviders, useAuthWallet } from './hooks/useAuthWallet';
import { usePoolPriceChart } from './hooks/usePoolPriceChart';
import { usePredictionMarket, type TxFeedback } from './hooks/usePredictionMarket';
import { Side, type RoundData, type RoundDuration } from './lib/constants';
import {
  isOnboardingCompleted,
  markOnboardingCompleted,
  shouldShowInitialOnboarding,
} from './lib/onboarding';
import {
  filterActiveActivityRows,
  formatUsdc,
  getOverallMarketStatus,
  mapContractError,
  selectRoundForDuration,
} from './lib/predictionMath';
import {
  isSoundEnabled,
  playBetConfirmedSound,
  playClaimSound,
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
  isWinCelebrationEnabled,
  loadSeenWinIds,
  saveSeenWinIds,
  setWinCelebrationEnabled,
  shouldTriggerResultPopup,
  type SettlementResultKind,
} from './lib/winCelebration';

function getInitialQueryFlags(): { autostart: boolean; tour: boolean } {
  if (typeof window === 'undefined') return { autostart: false, tour: false };
  const params = new URLSearchParams(window.location.search);
  return {
    autostart: params.get('autostart') === '1',
    tour: params.get('tour') === '1',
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

  const poolChart = usePoolPriceChart();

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
  const [duration, setDuration] = useState<RoundDuration>(30);
  const [adminOpen, setAdminOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [winPopupOn, setWinPopupOn] = useState(() => isWinCelebrationEnabled());
  const [resultModal, setResultModal] = useState<{
    round: RoundData;
    kind: SettlementResultKind;
  } | null>(null);
  const [txFeedback, setTxFeedback] = useState<TxFeedback>({ stage: 'idle' });

  const wasAuthenticatedRef = useRef(authenticated);
  const seenWinIdsRef = useRef<Set<string>>(loadSeenWinIds(address));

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
      }
      if (winPopupOn) {
        setResultModal({ round: r, kind });
      }
      break;
    }
  }, [authenticated, address, rounds, positions, winPopupOn, soundOn]);

  useEffect(() => {
    const unlock = () => unlockAudio();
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

  const activeRound = selectRoundForDuration(rounds, duration);
  const activePosition = activeRound
    ? positions[activeRound.id.toString()]
    : undefined;

  const overallMarketStatus = getOverallMarketStatus(rounds);
  const liveActivityRows = useMemo(
    () => filterActiveActivityRows(activityRows, rounds),
    [activityRows, rounds],
  );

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

        if (isSupabaseConfigured && amount > 0n) {
          try {
            const inserted = await insertActivityRow({
              wallet: address,
              round_id: Number(round.id),
              side: side === Side.Up ? 'UP' : 'DOWN',
              amount: Number(formatUsdc(amount, 6)),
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
    [address, allowance, approveUsdc, submitBet, appendRow, refresh],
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
  }, []);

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

          <MarketBanner marketStatus={overallMarketStatus} />

          {activeTab === 'play' && (
            <>
              <PoolPriceChart
                points={poolChart.points}
                summary={poolChart.summary}
                loading={poolChart.loading}
                error={poolChart.error}
              />

              <ChatFeed
                rows={liveActivityRows}
                loading={activityLoading || (roundsLoading && rounds.length === 0)}
                error={activityError}
              />

              <RoundPanel
                duration={duration}
                onDurationChange={setDuration}
                round={activeRound}
                position={activePosition}
                loading={roundsLoading}
                loadError={loadError}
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
            </>
          )}

          {authenticated && activeTab === 'history' && (
            <HistoryPage
              rounds={rounds}
              positions={positions}
              loading={roundsLoading || positionsLoading}
              onRefresh={refresh}
              onClaim={handleClaim}
            />
          )}

          {authenticated && activeTab === 'wallet' && (
            <WalletPage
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

          <BottomNav
            activeTab={activeTab}
            authenticated={authenticated}
            onTabChange={handleTabChange}
            claimableCount={claimableRounds.length}
          />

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
