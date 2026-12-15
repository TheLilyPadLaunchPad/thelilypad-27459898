import { useQuery } from '@tanstack/react-query';
import { getAddressTransactions } from '@/chains/solana/helius';
import { useWallet } from '@/providers/WalletProvider';
import { useAccountSession } from '@/hooks/useAccountSession';

/**
 * Hook to fetch and manage Helius parsed transaction history
 */
export const useHeliusTransactions = (active = true) => {
    const { address, network, chainType } = useWallet();
    const { user } = useAccountSession();

    return useQuery({
        queryKey: ['helius-transactions', user?.id, address, network, chainType],
        queryFn: async () => {
            if (!address || chainType !== 'solana') return [];
            return await getAddressTransactions(address, network);
        },
        enabled: active && !!address && chainType === 'solana',
        retry: false,
        // Refetch on window focus to get latest on-chain activity
        refetchOnWindowFocus: true,
        // Cache for 1 minute
        staleTime: 1000 * 60,
    });
};

/**
 * Hook to parse a specific transaction signature using Helius
 */
export const useParseHeliusTransaction = (signature: string | null) => {
    const { network, chainType } = useWallet();
    const { user } = useAccountSession();
    const isSolanaMainnet = chainType === 'solana' && network === 'mainnet';

    return useQuery({
        queryKey: ['helius-parse-tx', user?.id, signature, network, chainType],
        queryFn: async () => {
            if (!signature || !isSolanaMainnet) return null;
            const { parseTransactions } = await import('@/chains/solana/helius');
            const results = await parseTransactions([signature]);
            return results.length > 0 ? results[0] : null;
        },
        enabled: !!signature && isSolanaMainnet,
        retry: false,
        staleTime: 1000 * 60 * 5, // Cache for 5 mins
    });
};
