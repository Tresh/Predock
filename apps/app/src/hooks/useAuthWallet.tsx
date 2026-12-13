import React, { Component, createContext, useContext, useState } from 'react';
import {
  PrivyProvider,
  useConnectWallet,
  useCreateWallet,
  useLoginWithEmail,
  useLoginWithSiwe,
  usePrivy,
  useWallets,
  type User,
} from '@privy-io/react-auth';
import { WagmiProvider as PrivyWagmiProvider, useSetActiveWallet } from '@privy-io/wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getAddress, stringToHex } from 'viem';
import { base } from 'viem/chains';
import {
  useAccount,
  useConnect,
  useConnectors,
  useSwitchChain,
  WagmiProvider as StandardWagmiProvider,
} from 'wagmi';
import { injected } from 'wagmi/connectors';
import { BASE_MAINNET_CHAIN_ID } from '../lib/constants';
import type { DiscoveredWalletProvider } from '../lib/injectedWallets';
import { fallbackWagmiConfig, privyWagmiConfig } from '../lib/wagmiConfig';

const privyAppId = (import.meta.env.VITE_PRIVY_APP_ID as string | undefined)?.trim() ?? '';
const adminAddress = ((import.meta.env.VITE_ADMIN_ADDRESS as string | undefined)?.trim() ?? '').toLowerCase();

export const isPrivyConfigured = Boolean(privyAppId);

export function getLinkedEthereumWalletAddress(
  user: Pick<User, 'linkedAccounts' | 'wallet'> | null | undefined,
): `0x${string}` | undefined {
  const linkedWallet = user?.linkedAccounts?.find(
    (account) =>
      account.type === 'wallet' &&
      (!('chainType' in account) || !account.chainType || account.chainType === 'ethereum') &&
      typeof account.address === 'string' &&
      account.address.startsWith('0x'),
  );

  const candidateAddress =
    linkedWallet && linkedWallet.type === 'wallet'
      ? linkedWallet.address
      : user?.wallet &&
          (!('chainType' in user.wallet) || !user.wallet.chainType || user.wallet.chainType === 'ethereum') &&
          typeof user.wallet.address === 'string' &&
          user.wallet.address.startsWith('0x')
        ? user.wallet.address
        : undefined;

  if (!candidateAddress) return undefined;

  try {
    return getAddress(candidateAddress) as `0x${string}`;
  } catch {
    return candidateAddress as `0x${string}`;
  }
}

interface AuthWalletContextValue {
  ready: boolean;
  authenticated: boolean;
  address: `0x${string}` | undefined;
  userEmail: string | undefined;
  chainId: number | undefined;
  isWrongNetwork: boolean;
  isAdmin: boolean;
  isPrivyConfigured: boolean;
  walletCreating: boolean;
  privyError: string | null;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (code: string) => Promise<void>;
  ensureWallet: () => Promise<void>;
  connectInjectedWallet: (wallet: DiscoveredWalletProvider) => Promise<void>;
  connectWalletConnectFallback: () => void;
  disconnectWallet: () => Promise<void>;
  switchToBase: () => Promise<void>;
  setupNoticeOpen: boolean;
  closeSetupNotice: () => void;
}

const AuthWalletContext = createContext<AuthWalletContextValue | null>(null);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 2000,
    },
  },
});

function formatAuthError(err: unknown, fallback: string): string {
  if (typeof err === 'string') {
    const trimmed = err.trim();
    if (trimmed && trimmed !== '[object Object]') {
      return trimmed.length > 140 ? `${trimmed.slice(0, 140)}...` : trimmed;
    }
    return fallback;
  }
  if (err && typeof err === 'object') {
    const rec = err as { shortMessage?: unknown; message?: unknown; code?: number | string };
    const msg =
      typeof rec.message === 'string' && rec.message.trim() !== '[object Object]'
        ? rec.message.trim()
        : typeof rec.shortMessage === 'string' && rec.shortMessage.trim() !== '[object Object]'
          ? rec.shortMessage.trim()
          : '';
    if (rec.code === 4001 || msg.toLowerCase().includes('user rejected')) {
      return 'Request canceled in your wallet.';
    }
    if (msg) {
      return msg.length > 140 ? `${msg.slice(0, 140)}...` : msg;
    }
  }
  return fallback;
}

function PrivyWalletBridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, user, logout } = usePrivy();
  const { wallets } = useWallets();
  const { createWallet } = useCreateWallet();
  const { setActiveWallet } = useSetActiveWallet();
  const { address, chainId } = useAccount();
  const connectors = useConnectors();
  const { connectAsync } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const { generateSiweMessage, loginWithSiwe } = useLoginWithSiwe();
  const { connectWallet: openPrivyWalletConnect } = useConnectWallet();

  const latestLoggedInUserRef = React.useRef<User | null>(null);
  const creatingWalletPromiseRef = React.useRef<Promise<`0x${string}` | undefined> | null>(null);
  const [createdWalletAddress, setCreatedWalletAddress] = useState<`0x${string}` | undefined>(
    undefined,
  );
  const [walletCreating, setWalletCreating] = useState(false);

  const { sendCode, loginWithCode } = useLoginWithEmail({
    onComplete: ({ user: loggedInUser }) => {
      latestLoggedInUserRef.current = loggedInUser;
    },
  });

  React.useEffect(() => {
    if (!authenticated) {
      latestLoggedInUserRef.current = null;
      setCreatedWalletAddress(undefined);
    }
  }, [authenticated]);

  const ethWallets = React.useMemo(
    () =>
      wallets.filter(
        (wallet) =>
          wallet.type === 'ethereum' &&
          typeof wallet.address === 'string' &&
          wallet.address.startsWith('0x'),
      ),
    [wallets],
  );
  const primaryWallet = ethWallets[0] ?? wallets[0];
  const linkedEthAddress = getLinkedEthereumWalletAddress(user ?? latestLoggedInUserRef.current);

  const ensureEmbeddedWallet = React.useCallback(
    async (targetUser?: User | null): Promise<`0x${string}` | undefined> => {
      const candidateUser = targetUser ?? user ?? latestLoggedInUserRef.current;
      const existingLinked = getLinkedEthereumWalletAddress(candidateUser);
      if (existingLinked) {
        return existingLinked;
      }

      const existingConnected = ethWallets[0]?.address;
      if (existingConnected && existingConnected.startsWith('0x')) {
        return existingConnected as `0x${string}`;
      }

      if (createdWalletAddress) {
        return createdWalletAddress;
      }

      if (creatingWalletPromiseRef.current) {
        return creatingWalletPromiseRef.current;
      }

      const task = (async () => {
        setWalletCreating(true);
        try {
          const created = await createWallet();
          if (created?.address && created.address.startsWith('0x')) {
            const formatted = getAddress(created.address) as `0x${string}`;
            setCreatedWalletAddress(formatted);
            return formatted;
          }
          return undefined;
        } catch (err) {
          const msg =
            err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
          if (msg.includes('already has an embedded wallet')) {
            return (
              getLinkedEthereumWalletAddress(user ?? latestLoggedInUserRef.current) ??
              (ethWallets[0]?.address as `0x${string}` | undefined)
            );
          }
          throw err;
        } finally {
          setWalletCreating(false);
          creatingWalletPromiseRef.current = null;
        }
      })();

      creatingWalletPromiseRef.current = task;
      return task;
    },
    [user, ethWallets, createdWalletAddress, createWallet],
  );

  // Automatically provision an embedded wallet if an authenticated email user has none yet
  // (e.g. restored session from before wallet provisioning).
  React.useEffect(() => {
    if (!ready || !authenticated) return;
    if (primaryWallet || linkedEthAddress || createdWalletAddress) return;
    void ensureEmbeddedWallet(user ?? latestLoggedInUserRef.current).catch(() => {
      // Errors can be retried cleanly from the sign-in modal.
    });
  }, [
    ready,
    authenticated,
    primaryWallet,
    linkedEthAddress,
    createdWalletAddress,
    user,
    ensureEmbeddedWallet,
  ]);

  // @privy-io/wagmi builds connectors asynchronously after Privy wallets appear;
  // depend on reactive `connectors` so setActiveWallet retries as soon as the connector registers.
  React.useEffect(() => {
    if (!authenticated || !primaryWallet || address) return;
    if (connectors.length === 0) return;
    void setActiveWallet(primaryWallet);
  }, [authenticated, primaryWallet, address, connectors, setActiveWallet]);

  const resolvedAddress = (
    address ??
    primaryWallet?.address ??
    linkedEthAddress ??
    createdWalletAddress
  ) as `0x${string}` | undefined;
  const resolvedChainId = chainId;
  const isWrongNetwork = Boolean(
    authenticated && resolvedAddress && resolvedChainId && resolvedChainId !== BASE_MAINNET_CHAIN_ID,
  );

  const isAdmin = Boolean(
    adminAddress && resolvedAddress && resolvedAddress.toLowerCase() === adminAddress,
  );

  const userEmail = user?.email?.address ?? latestLoggedInUserRef.current?.email?.address;

  const sendEmailCode = async (email: string) => {
    const cleanedEmail = email.trim();
    try {
      if (authenticated) {
        if (userEmail && userEmail.toLowerCase() === cleanedEmail.toLowerCase()) {
          await ensureEmbeddedWallet(user ?? latestLoggedInUserRef.current);
          return;
        }
        latestLoggedInUserRef.current = null;
        setCreatedWalletAddress(undefined);
        await logout();
      }
      await sendCode({ email: cleanedEmail });
    } catch (err) {
      throw new Error(formatAuthError(err, 'Could not send verification code.'));
    }
  };

  const verifyEmailCode = async (code: string) => {
    try {
      if (!authenticated) {
        await loginWithCode({ code: code.trim() });
      }
      await ensureEmbeddedWallet(latestLoggedInUserRef.current ?? user);
    } catch (err) {
      throw new Error(formatAuthError(err, 'Invalid or expired code. Try again.'));
    }
  };

  const ensureWallet = async () => {
    try {
      await ensureEmbeddedWallet(latestLoggedInUserRef.current ?? user);
    } catch (err) {
      throw new Error(formatAuthError(err, 'Could not create your Base wallet. Try again.'));
    }
  };

  const connectInjectedWallet = async (walletInfo: DiscoveredWalletProvider) => {
    try {
      if (authenticated) {
        latestLoggedInUserRef.current = null;
        setCreatedWalletAddress(undefined);
        await logout();
      }

      const accounts = (await walletInfo.provider.request({
        method: 'eth_requestAccounts',
      })) as string[] | undefined;

      const rawAccount = accounts?.[0];
      if (!rawAccount) {
        throw new Error('No wallet account was returned.');
      }
      const checksumAddress = getAddress(rawAccount);

      // Try switching to Base mainnet cleanly; non-fatal if wallet declines (Wrong Network UI handles it).
      try {
        const currentHexChain = (await walletInfo.provider.request({
          method: 'eth_chainId',
        })) as string | undefined;
        if (currentHexChain && parseInt(currentHexChain, 16) !== BASE_MAINNET_CHAIN_ID) {
          await walletInfo.provider.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: `0x${BASE_MAINNET_CHAIN_ID.toString(16)}` }],
          });
        }
      } catch {
        // Ignore network switch rejection during SIWE; Wrong Network banner handles switch later.
      }

      const message = await generateSiweMessage({
        address: checksumAddress,
        chainId: `eip155:${BASE_MAINNET_CHAIN_ID}`,
      });

      const signature = (await walletInfo.provider.request({
        method: 'personal_sign',
        params: [stringToHex(message), checksumAddress],
      })) as string;

      await loginWithSiwe({
        message,
        signature,
        walletClientType: walletInfo.walletClientType,
        connectorType: 'injected',
      });

      try {
        await connectAsync({
          connector: injected({
            target: {
              id: walletInfo.id,
              name: walletInfo.name,
              provider: walletInfo.provider as never,
            },
          }),
        });
      } catch {
        // PrivyWalletBridge also syncs active wallet via useWallets.
      }
    } catch (err) {
      throw new Error(formatAuthError(err, 'Could not connect wallet.'));
    }
  };

  const switchToBase = async () => {
    if (switchChainAsync) {
      await switchChainAsync({ chainId: BASE_MAINNET_CHAIN_ID });
      return;
    }
    if (primaryWallet && 'switchChain' in primaryWallet) {
      await primaryWallet.switchChain(BASE_MAINNET_CHAIN_ID);
    }
  };

  return (
    <AuthWalletContext.Provider
      value={{
        ready,
        authenticated,
        address: resolvedAddress,
        userEmail,
        chainId: resolvedChainId,
        isWrongNetwork,
        isAdmin,
        isPrivyConfigured: true,
        walletCreating,
        privyError: null,
        sendEmailCode,
        verifyEmailCode,
        ensureWallet,
        connectInjectedWallet,
        connectWalletConnectFallback: () => openPrivyWalletConnect({ walletChainType: 'ethereum-only' }),
        disconnectWallet: async () => {
          latestLoggedInUserRef.current = null;
          setCreatedWalletAddress(undefined);
          await logout();
        },
        switchToBase,
        setupNoticeOpen: false,
        closeSetupNotice: () => {},
      }}
    >
      {children}
    </AuthWalletContext.Provider>
  );
}

function FallbackWalletBridge({
  children,
  privyError = null,
}: {
  children: React.ReactNode;
  privyError?: string | null;
}) {
  const [setupNoticeOpen, setSetupNoticeOpen] = useState(false);

  const openNotice = async () => {
    setSetupNoticeOpen(true);
    throw new Error(privyError || 'Set VITE_PRIVY_APP_ID to enable sign-in.');
  };

  return (
    <AuthWalletContext.Provider
      value={{
        ready: true,
        authenticated: false,
        address: undefined,
        userEmail: undefined,
        chainId: undefined,
        isWrongNetwork: false,
        isAdmin: false,
        isPrivyConfigured: false,
        walletCreating: false,
        privyError,
        sendEmailCode: openNotice,
        verifyEmailCode: openNotice,
        ensureWallet: async () => {},
        connectInjectedWallet: openNotice,
        connectWalletConnectFallback: () => setSetupNoticeOpen(true),
        disconnectWallet: async () => {},
        switchToBase: async () => {},
        setupNoticeOpen,
        closeSetupNotice: () => setSetupNoticeOpen(false),
      }}
    >
      {children}
    </AuthWalletContext.Provider>
  );
}

class PrivyErrorBoundary extends Component<
  { children: React.ReactNode; fallback: (errorMsg: string) => React.ReactNode },
  { errorMsg: string | null }
> {
  state: { errorMsg: string | null } = { errorMsg: null };

  static getDerivedStateFromError(error: Error) {
    return { errorMsg: error?.message || 'Wallet login could not initialize.' };
  }

  render() {
    if (this.state.errorMsg) {
      return this.props.fallback(this.state.errorMsg);
    }
    return this.props.children;
  }
}

export function AppProviders({
  children,
  theme = 'dark',
}: {
  children: React.ReactNode;
  theme?: 'light' | 'dark';
}) {
  if (!isPrivyConfigured) {
    return (
      <QueryClientProvider client={queryClient}>
        <StandardWagmiProvider config={fallbackWagmiConfig}>
          <FallbackWalletBridge>{children}</FallbackWalletBridge>
        </StandardWagmiProvider>
      </QueryClientProvider>
    );
  }

  return (
    <PrivyErrorBoundary
      fallback={(errorMsg) => (
        <QueryClientProvider client={queryClient}>
          <StandardWagmiProvider config={fallbackWagmiConfig}>
            <FallbackWalletBridge privyError={errorMsg}>
              {children}
            </FallbackWalletBridge>
          </StandardWagmiProvider>
        </QueryClientProvider>
      )}
    >
      <PrivyProvider
        appId={privyAppId}
        config={{
          loginMethods: ['email', 'wallet'],
          appearance: {
            theme,
            accentColor: '#16A34A',
            showWalletLoginFirst: false,
            walletChainType: 'ethereum-only',
            walletList: [
              'detected_wallets',
              'metamask',
              'coinbase_wallet',
              'rainbow',
              'wallet_connect',
            ],
          },
          defaultChain: base,
          supportedChains: [base],
          embeddedWallets: {
            showWalletUIs: false,
            ethereum: {
              createOnLogin: 'users-without-wallets',
            },
          },
        }}
      >
        <QueryClientProvider client={queryClient}>
          <PrivyWagmiProvider config={privyWagmiConfig}>
            <PrivyWalletBridge>{children}</PrivyWalletBridge>
          </PrivyWagmiProvider>
        </QueryClientProvider>
      </PrivyProvider>
    </PrivyErrorBoundary>
  );
}

export function useAuthWallet(): AuthWalletContextValue {
  const ctx = useContext(AuthWalletContext);
  if (!ctx) {
    throw new Error('useAuthWallet must be used inside AppProviders');
  }
  return ctx;
}
