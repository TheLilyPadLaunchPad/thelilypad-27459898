import { useState, useEffect, useCallback, useRef } from "react";
import { useWallet } from "@/providers/WalletProvider";
import { supabase } from "@/integrations/supabase/client";
import { useAccountSession } from "@/hooks/useAccountSession";
import { requestSplTokenAccounts } from "@/lib/splTokenRequest";

export interface SPLToken {
  mint: string;
  balance: number;
  decimals: number;
  uiAmount: string;
  symbol?: string;
  name?: string;
  logoURI?: string;
}

// Popular token list for symbol/name resolution
const KNOWN_TOKENS: Record<string, { symbol: string; name: string; logoURI?: string }> = {
  "So11111111111111111111111111111111111111112": { symbol: "SOL", name: "Wrapped SOL" },
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v": { symbol: "USDC", name: "USD Coin" },
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB": { symbol: "USDT", name: "Tether USD" },
  "7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj": { symbol: "stSOL", name: "Lido Staked SOL" },
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So": { symbol: "mSOL", name: "Marinade Staked SOL" },
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263": { symbol: "BONK", name: "Bonk" },
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN": { symbol: "JUP", name: "Jupiter" },
  "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof": { symbol: "RNDR", name: "Render Token" },
  "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3": { symbol: "PYTH", name: "Pyth Network" },
  "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL": { symbol: "JTO", name: "Jito" },
};

export function useSPLTokens() {
  const { address, chainType, network, isConnected } = useWallet();
  const { user, loading: accountLoading } = useAccountSession();
  const generation = useRef(0);
  const [tokens, setTokens] = useState<SPLToken[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTokens = useCallback(async () => {
    const current = ++generation.current;
    if (!address || chainType !== "solana" || !isConnected) {
      setTokens([]);
      setError(null);
      setIsLoading(false);
      return;
    }
    if (accountLoading || !user) {
      setTokens([]);
      setIsLoading(false);
      setError(accountLoading ? null : "Sign in and approve your wallet link to view token balances.");
      return;
    }

    setIsLoading(true);
    setTokens([]);
    setError(null);

    try {
      const tokenAccounts = await requestSplTokenAccounts(supabase, address, network || "mainnet");
      
      const parsedTokens: SPLToken[] = tokenAccounts
        .map((account) => {
          const info = account.account?.data?.parsed?.info;
          if (!info?.tokenAmount) return null;
          const mint = info.mint;
          const tokenAmount = info.tokenAmount;
          
          // Skip zero balances
          if (tokenAmount.amount === "0") return null;

          const knownToken = KNOWN_TOKENS[mint];
          
          return {
            mint,
            balance: parseInt(tokenAmount.amount),
            decimals: tokenAmount.decimals,
            uiAmount: tokenAmount.uiAmountString || String(tokenAmount.uiAmount ?? 0),
            symbol: knownToken?.symbol,
            name: knownToken?.name,
            logoURI: knownToken?.logoURI,
          };
        })
        .filter(Boolean) as SPLToken[];

      // Sort by balance (highest first), then by symbol
      parsedTokens.sort((a, b) => {
        if (a.symbol && !b.symbol) return -1;
        if (!a.symbol && b.symbol) return 1;
        return parseFloat(b.uiAmount) - parseFloat(a.uiAmount);
      });

      if (current === generation.current) setTokens(parsedTokens);
    } catch (err) {
      if (current !== generation.current) return;
      setError(err instanceof Error ? err.message : "Failed to fetch tokens");
      setTokens([]);
    } finally {
      if (current === generation.current) setIsLoading(false);
    }
  }, [address, chainType, network, isConnected, user, accountLoading]);

  // Fetch tokens when wallet connects or changes
  useEffect(() => {
    fetchTokens();
    return () => { generation.current++; };
  }, [fetchTokens]);

  // Refresh every 30 seconds if connected
  useEffect(() => {
    if (!isConnected || chainType !== "solana" || !user || accountLoading) return;

    const interval = setInterval(fetchTokens, 30000);
    return () => clearInterval(interval);
  }, [isConnected, chainType, fetchTokens, user, accountLoading]);

  return {
    tokens,
    isLoading,
    error,
    refetch: fetchTokens,
    totalTokens: tokens.length,
  };
}
