import { useState } from 'react';
import { useWallet } from '@/providers/WalletProvider';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export function AdminSolanaNetworkSelect() {
  const { isAdmin, loading } = useIsAdmin();
  const { chainType, network, switchNetwork, isTransactionPending } = useWallet();
  const [switching, setSwitching] = useState(false);
  if (loading || !isAdmin || chainType !== 'solana') return null;
  const selectNetwork = async (value: string) => {
    if (value !== 'mainnet' && value !== 'devnet' && value !== 'testnet') return;
    setSwitching(true);
    try {
      await switchNetwork(value);
      toast.success(`Solana ${value === 'mainnet' ? 'Mainnet' : value === 'devnet' ? 'Devnet' : 'Testnet'} selected`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Network switch failed. Try again.');
    } finally {
      setSwitching(false);
    }
  };
  return (
    <Select value={network} onValueChange={selectNetwork} disabled={switching || isTransactionPending}>
      <SelectTrigger aria-label="Solana network" className="w-32 sm:w-40 h-9 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="mainnet">Solana Mainnet</SelectItem>
        <SelectItem value="devnet">Solana Devnet</SelectItem>
        <SelectItem value="testnet">Solana Testnet</SelectItem>
      </SelectContent>
    </Select>
  );
}