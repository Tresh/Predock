const TBA_PROVIDER_IDENTIFIER = 'isCoinbaseBrowser';

export function getInjectedProvider() {
  try {
    let injectedProvider = (window as unknown as { ethereum?: Record<string, unknown> }).ethereum;
    if (!injectedProvider) {
      try {
        injectedProvider = (window.top as unknown as { ethereum?: Record<string, unknown> } | null)?.ethereum;
      } catch {
        // Cross-origin iframe blocks access to window.top.ethereum
        injectedProvider = undefined;
      }
    }
    if (injectedProvider?.[TBA_PROVIDER_IDENTIFIER]) {
      return injectedProvider;
    }
  } catch {
    return null;
  }
  return null;
}
