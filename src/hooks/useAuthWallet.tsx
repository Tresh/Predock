import React, { Component, createContext, useContext, useState } from 'react';
import { PrivyProvider, usePrivy, useWallets } from '@privy-io/react-auth';
import { WagmiProvider as PrivyWagmiProvider, useSetActiveWallet } from '@privy-io/wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { baseSepolia } from 'viem/chains';
import { useAccount, useSwitchChain, WagmiProvider as StandardWagmiProvider } from 'wagmi';
import { BASE_SEPOLIA_CHAIN_ID } from '../lib/constants';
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
  connectWallet: () => void;
  connectWithEmail: () => void;
  connectExternalWallet: () => void;
  disconnectWallet: () => Promise<void>;
  switchToBaseSepolia: () => Promise<void>;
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

function PrivyWalletBridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const { setActiveWallet } = useSetActiveWallet();
  const { address, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();

  const primaryWallet = wallets[0];
  React.useEffect(() => {
    if (authenticated && primaryWallet && !address) {
      void setActiveWallet(primaryWallet);
    }
  }, [authenticated, primaryWallet, address, setActiveWallet]);

  const resolvedAddress = (address ?? primaryWallet?.address) as `0x${string}` | undefined;
  const resolvedChainId = chainId;
  const isWrongNetwork = Boolean(
    authenticated && resolvedAddress && resolvedChainId && resolvedChainId !== BASE_SEPOLIA_CHAIN_ID,
  );

  const isAdmin = Boolean(
    adminAddress && resolvedAddress && resolvedAddress.toLowerCase() === adminAddress,
  );

  const userEmail = user?.email?.address;

  const switchToBaseSepolia = async () => {
    if (switchChainAsync) {
      await switchChainAsync({ chainId: BASE_SEPOLIA_CHAIN_ID });
      return;
    }
    if (primaryWallet && 'switchChain' in primaryWallet) {
      await primaryWallet.switchChain(BASE_SEPOLIA_CHAIN_ID);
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
        connectWallet: () => login(),
        connectWithEmail: () => login({ loginMethods: ['email'] }),
        connectExternalWallet: () => login({ loginMethods: ['wallet'] }),
        disconnectWallet: async () => {
          await logout();
        },
        switchToBaseSepolia,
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
        connectWallet: () => setSetupNoticeOpen(true),
        connectWithEmail: () => setSetupNoticeOpen(true),
        connectExternalWallet: () => setSetupNoticeOpen(true),
        disconnectWallet: async () => {},
        switchToBaseSepolia: async () => {},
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
  theme = 'light',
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
          defaultChain: baseSepolia,
          supportedChains: [baseSepolia],
          embeddedWallets: {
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
