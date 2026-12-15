import { supabase } from "@/integrations/supabase/client";
import { requestWalletHistory } from '@/lib/walletHistoryRequest';
/**
 * Helius Enhanced API Types
 */

export interface HeliusTokenTransfer {
    fromUserAccount: string;
    toUserAccount: string;
    amount: number;
    mint: string;
}

export interface HeliusNftEvent {
    description: string;
    type: string;
    source: string;
    amount: number;
    fee: number;
    signature: string;
    timestamp: number;
    nfts: {
        mint: string;
        tokenStandard: string;
    }[];
}

export interface HeliusParsedTransaction {
    description: string;
    type: string;
    source: string;
    fee: number;
    signature: string;
    timestamp: number;
    nativeTransfers?: {
        fromUserAccount: string;
        toUserAccount: string;
        amount: number;
    }[];
    tokenTransfers?: HeliusTokenTransfer[];
    events?: {
        nft?: HeliusNftEvent;
    };
}

/**
 * All Helius Enhanced API calls go through the `helius-proxy` edge function
 * so the Helius API key never ships to the browser.
 */
const PROJECT_URL = String(import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "");
const ANON_KEY = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "");
const PROXY_URL = `${PROJECT_URL}/functions/v1/helius-proxy`;

// The proxy requires a non-guest account; callers show sign-in guidance.
const proxyHeaders = async (): Promise<Record<string, string> | null> => {
    if (!PROJECT_URL || !ANON_KEY) return null;
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token || data.session?.user.is_anonymous) return null;
    return { apikey: ANON_KEY, Authorization: `Bearer ${token}` };
};

export async function getAddressTransactions(address: string, network = 'mainnet'): Promise<HeliusParsedTransaction[]> {
    return requestWalletHistory(supabase, address, network, PROXY_URL, ANON_KEY);
}

export async function parseTransactions(signatures: string[]): Promise<HeliusParsedTransaction[]> {
    if (signatures.length === 0) return [];
        const headers = await proxyHeaders();
        if (!headers) throw new Error('Sign in with your email to look up a transaction.');
        const r = await fetch(`${PROXY_URL}?action=parse-transactions`, {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ transactions: signatures }),
        });
        if (!r.ok) throw new Error('Transaction lookup is temporarily unavailable. Try again shortly.');
        const result = await r.json();
        if (!Array.isArray(result)) throw new Error('Transaction lookup is temporarily unavailable. Try again shortly.');
        return result;
}
