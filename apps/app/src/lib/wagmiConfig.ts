import { createConfig as createPrivyWagmiConfig } from '@privy-io/wagmi';
import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';
import { createConfig as createStandardWagmiConfig } from 'wagmi';

const rpcUrl = (import.meta.env.VITE_BASE_MAINNET_RPC_URL as string | undefined)?.trim();
const transport = rpcUrl ? http(rpcUrl) : http();

export const privyWagmiConfig = createPrivyWagmiConfig({
  chains: [base],
  transports: {
    [base.id]: transport,
  },
});

export const fallbackWagmiConfig = createStandardWagmiConfig({
  chains: [base],
  transports: {
    [base.id]: transport,
  },
});

export const baseMainnetClient = createPublicClient({
  chain: base,
  transport,
});
