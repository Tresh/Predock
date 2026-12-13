export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
}

export interface DiscoveredWalletProvider {
  id: string;
  name: string;
  rdns: string;
  icon?: string;
  walletClientType: string;
  provider: Eip1193Provider;
}

interface Eip6963AnnounceDetail {
  info: {
    uuid: string;
    name: string;
    icon: string;
    rdns: string;
  };
  provider: Eip1193Provider;
}

export function inferWalletClientType(rdns: string, name: string): string {
  const key = `${rdns} ${name}`.toLowerCase();
  if (key.includes('metamask')) return 'metamask';
  if (key.includes('coinbase')) return 'coinbase_wallet';
  if (key.includes('rainbow')) return 'rainbow';
  if (key.includes('rabby')) return 'rabby_wallet';
  if (key.includes('phantom')) return 'phantom';
  if (key.includes('brave')) return 'brave_wallet';
  if (key.includes('okx')) return 'okx_wallet';
  if (key.includes('zerion')) return 'zerion';
  return 'detected_wallet';
}

export function subscribeInjectedWallets(
  onUpdate: (providers: DiscoveredWalletProvider[]) => void,
): () => void {
  if (typeof window === 'undefined') {
    onUpdate([]);
    return () => {};
  }

  const byId = new Map<string, DiscoveredWalletProvider>();

  const emit = () => {
    const list = Array.from(byId.values());
    if (list.length === 0) {
      const legacy = (window as unknown as { ethereum?: Eip1193Provider & { isMetaMask?: boolean; isCoinbaseWallet?: boolean; isRabby?: boolean } }).ethereum;
      if (legacy && typeof legacy.request === 'function') {
        const name = legacy.isRabby
          ? 'Rabby Wallet'
          : legacy.isCoinbaseWallet
            ? 'Coinbase Wallet'
            : legacy.isMetaMask
              ? 'MetaMask'
              : 'Browser Wallet';
        onUpdate([
          {
            id: 'window-ethereum',
            name,
            rdns: 'window.ethereum',
            walletClientType: inferWalletClientType('', name),
            provider: legacy,
          },
        ]);
        return;
      }
    }
    onUpdate(list);
  };

  const handleAnnounce = (event: Event) => {
    const detail = (event as CustomEvent<Eip6963AnnounceDetail>).detail;
    if (!detail?.info?.uuid || !detail?.provider) return;
    const key = detail.info.rdns || detail.info.uuid;
    byId.set(key, {
      id: key,
      name: detail.info.name,
      rdns: detail.info.rdns,
      icon: detail.info.icon,
      walletClientType: inferWalletClientType(detail.info.rdns, detail.info.name),
      provider: detail.provider,
    });
    emit();
  };

  window.addEventListener('eip6963:announceProvider', handleAnnounce);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  emit();

  return () => {
    window.removeEventListener('eip6963:announceProvider', handleAnnounce);
  };
}
