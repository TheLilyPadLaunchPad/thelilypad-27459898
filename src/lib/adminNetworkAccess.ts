import { useSyncExternalStore } from 'react';

// Session-only UI state, populated exclusively by the authenticated role query.
let verifiedAdmin = false;
const listeners = new Set<() => void>();
export const getAdminNetworkAccess = () => verifiedAdmin;
export function setAdminNetworkAccess(enabled: boolean) {
  if (verifiedAdmin === enabled) return false;
  verifiedAdmin = enabled;
  listeners.forEach(listener => listener());
  return true;
}
export function useAdminNetworkAccess() {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, getAdminNetworkAccess, () => false);
}

export function resolveSolanaNetwork(
  network: { id: string | number; chainNamespace?: string } | undefined,
  ids: { mainnet: string | number; devnet: string | number; testnet: string | number },
  admin: boolean,
): 'mainnet' | 'devnet' | 'testnet' | null {
  if (!network || network.chainNamespace !== 'solana') return null;
  if (String(network.id) === String(ids.devnet)) return admin ? 'devnet' : 'mainnet';
  if (String(network.id) === String(ids.testnet)) return admin ? 'testnet' : 'mainnet';
  return String(network.id) === String(ids.mainnet) ? 'mainnet' : null;
}