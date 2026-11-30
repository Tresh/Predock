import { createConfig as createPrivyWagmiConfig } from '@privy-io/wagmi';
import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';
import { createConfig as createStandardWagmiConfig } from 'wagmi';

const rpcUrl = (import.meta.env.VITE_BASE_SEPOLIA_RPC_URL as string | undefined)?.trim();
const transport = rpcUrl ? http(rpcUrl) : http();

export const privyWagmiConfig = createPrivyWagmiConfig({
  chains: [baseSepolia],
  transports: {
    [baseSepolia.id]: transport,
  },
});

export const fallbackWagmiConfig = createStandardWagmiConfig({
  chains: [baseSepolia],
  transports: {
    [baseSepolia.id]: transport,
  },
});

export const baseSepoliaClient = createPublicClient({
  chain: baseSepolia,
  transport,
});
