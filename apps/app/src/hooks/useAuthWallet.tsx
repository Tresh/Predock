import React, { Component, createContext, useContext, useState } from 'react';
import {
  PrivyProvider,
  useConnectWallet,
  useLoginWithEmail,
  useLoginWithSiwe,
  usePrivy,
  useWallets,
} from '@privy-io/react-auth';
import { WagmiProvider as PrivyWagmiProvider, useSetActiveWallet } from '@privy-io/wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getAddress, stringToHex } from 'viem';
import { base } from 'viem/chains';
import { useAccount, useConnect, useSwitchChain, WagmiProvider as StandardWagmiProvider } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { BASE_MAINNET_CHAIN_ID } from '../lib/constants';
import type { DiscoveredWalletProvider } from '../lib/injectedWallets';
import { fallbackWagmiConfig, privyWagmiConfig } from '../lib/wagmiConfig';

const privyAppId = (import.meta.env.VITE_PRIVY_APP_ID as string | undefined)?.trim() ?? '';
const adminAddress = ((import.meta.env.VITE_ADMIN_ADDRESS as string | undefined)?.trim() ?? '').toLowerCase();

export const isPrivyConfigured = Boolean(privyAppId);

interface AuthWalletContextValue {
  ready: boolean;
  authenticated: boolean;
  address: `0x${string}` | undefined;
  userEmail: string | undefined;
  chainId: number | undefined;
  isWrongNetwork: boolean;
  isAdmin: boolean;
  isPrivyConfigured: boolean;
  privyError: string | null;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (code: string) => Promise<void>;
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
  if (err && typeof err === 'object') {
    const rec = err as { shortMessage?: string; message?: string; code?: number | string };
    if (rec.code === 4001 || rec.message?.toLowerCase().includes('user rejected')) {
      return 'Request canceled in your wallet.';
    }
    if (rec.message) {
      return rec.message.length > 140 ? `${rec.message.slice(0, 140)}...` : rec.message;
    }
  }
  return fallback;
}

function PrivyWalletBridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, user, logout } = usePrivy();
  const { wallets } = useWallets();
  const { setActiveWallet } = useSetActiveWallet();
  const { address, chainId } = useAccount();
  const { connectAsync } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const { sendCode, loginWithCode } = useLoginWithEmail();
  const { generateSiweMessage, loginWithSiwe } = useLoginWithSiwe();
  const { connectWallet: openPrivyWalletConnect } = useConnectWallet();

  const primaryWallet = wallets[0];
  React.useEffect(() => {
    if (authenticated && primaryWallet && !address) {
      void setActiveWallet(primaryWallet);
    }
  }, [authenticated, primaryWallet, address, setActiveWallet]);

  const resolvedAddress = (address ?? primaryWallet?.address) as `0x${string}` | undefined;
  const resolvedChainId = chainId;
  const isWrongNetwork = Boolean(
    authenticated && resolvedAddress && resolvedChainId && resolvedChainId !== BASE_MAINNET_CHAIN_ID,
  );

  const isAdmin = Boolean(
    adminAddress && resolvedAddress && resolvedAddress.toLowerCase() === adminAddress,
  );

  const userEmail = user?.email?.address;

  const sendEmailCode = async (email: string) => {
    try {
      await sendCode({ email: email.trim() });
    } catch (err) {
      throw new Error(formatAuthError(err, 'Could not send verification code.'));
    }
  };

  const verifyEmailCode = async (code: string) => {
    try {
      await loginWithCode({ code: code.trim() });
    } catch (err) {
      throw new Error(formatAuthError(err, 'Invalid or expired code. Try again.'));
    }
  };

  const connectInjectedWallet = async (walletInfo: DiscoveredWalletProvider) => {
    try {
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
        privyError: null,
        sendEmailCode,
        verifyEmailCode,
        connectInjectedWallet,
        connectWalletConnectFallback: () => openPrivyWalletConnect({ walletChainType: 'ethereum-only' }),
        disconnectWallet: async () => {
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
        privyError,
        sendEmailCode: openNotice,
        verifyEmailCode: openNotice,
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
