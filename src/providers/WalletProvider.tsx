import React, { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef } from "react";
import { NetworkType, getSolanaRpcUrl } from "@/config/solana";
import { toast } from "sonner";
import { Connection } from "@solana/web3.js";
import { requestSolBalance } from "@/lib/splTokenRequest";
import { setArweaveSolanaProvider } from '@/integrations/arweave/solanaWalletAdapter';
import { useAccountSession } from "@/hooks/useAccountSession";
import { useChain } from "./ChainProvider";
import { setStoredChain, CHAINS } from "@/config/chains";
import { connectEvmChain, getEvmBalance } from "@/lib/evmWallets";
import { supabase } from "@/integrations/supabase/client";
import { connectJoeyWallet, disconnectJoeyWallet, isJoeyWalletConnected } from "@/lib/joeyWalletConnection";
import { connectXRPLWallet, type XRPLWalletProvider } from "@/lib/xrplWalletConnect";

// Reown AppKit React hooks. The AppKit singleton is initialised exactly once
// in `src/integrations/reown/appkit.ts` (called from `src/main.tsx`). Do NOT
// call `createAppKit()` here — duplicate inits trigger the "WalletConnect
// Core is already initialized" warning and break pairing.
import { useAppKit, useAppKitAccount, useAppKitNetwork, useAppKitProvider, useDisconnect } from '@reown/appkit/react';
import type { Provider } from '@reown/appkit-adapter-solana/react';
import { solana, solanaDevnet, solanaTestnet } from '@reown/appkit/networks';
import { REOWN_EVM_NETWORKS, evmChainKeyFromId, areAdminTestNetworksEnabled, getReownAppKit } from "@/integrations/reown/appkit";
import { useAdminNetworkAccess, resolveSolanaNetwork } from '@/lib/adminNetworkAccess';


// Types
export type WalletType = "reown" | "joey" | "evm";
export type ChainType = "solana" | "monad" | "xrpl" | "robinhood" | "apechain";
export type OAuthProvider = "google" | "apple";

interface WalletState {
  address: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  isTransactionPending: boolean;
  balance: string | null;
  balanceError?: string | null;
  network: NetworkType;
  walletType: WalletType | null;
  chainType: ChainType;
  authProvider?: string;
  isNewAccount?: boolean;
}

interface WalletContextType extends WalletState {
  connect: (walletType?: WalletType, chainType?: ChainType) => Promise<void>;
  connectWithOAuth: (provider: OAuthProvider) => Promise<void>;
  disconnect: () => void;
  switchNetwork: (network: NetworkType) => Promise<void>;
  getSolanaProvider: () => any;
  setTransactionPending: (pending: boolean) => void;
  ensureSupabaseSession: () => Promise<boolean>;
  discoveredWallets: any[];
  connection: Connection;
  connectXRPL: () => Promise<void>;
  connectXRPLNonCustodial: (provider: XRPLWalletProvider, address?: string, network?: 'mainnet' | 'testnet') => Promise<void>;
  connectMonad: () => Promise<void>;
  connectRobinhood: () => Promise<void>;
  /** Chain id the injected EVM wallet currently reports (null for non-EVM). */
  evmChainId: number | null;
  /** True when an EVM wallet is on a different network than the selected chain. */
  isWrongNetwork: boolean;
  switchToExpectedNetwork: () => Promise<void>;
  signXRPLTransaction: (txJson: any, network?: 'mainnet' | 'testnet') => Promise<any>;
}

const WalletContext = createContext<WalletContextType | null>(null);

export const useWallet = () => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("useWallet must be used within a WalletProvider");
  }
  return context;
};

export const WalletProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { chain } = useChain();
  const { user, loading: accountLoading } = useAccountSession();
  const adminNetworkAccess = useAdminNetworkAccess();
  
  // Reown Hooks
  const { address: reownAddress, isConnected: isReownConnected, status: reownStatus } = useAppKitAccount();
  const { walletProvider: reownProvider } = useAppKitProvider<Provider>('solana');
  const { walletProvider: reownEvmProvider } = useAppKitProvider<any>('eip155');
  const { caipNetwork, chainId: reownChainId, switchNetwork: reownSwitchNetwork } = useAppKitNetwork();
  const reownNamespace = (caipNetwork as any)?.chainNamespace as string | undefined;
  const reownEvmChain = reownNamespace === 'eip155' ? evmChainKeyFromId(reownChainId) : null;
  const { open } = useAppKit();
  const { disconnect: reownDisconnect } = useDisconnect();

  const [state, setState] = useState<WalletState>(() => {
    return {
      address: null,
      isConnected: false,
      isConnecting: false,
      isTransactionPending: false,
      balance: null,
      // Start on mainnet until the authenticated role check resolves.
      network: "mainnet" as NetworkType,
      walletType: "reown",
      chainType: "solana",
    };
  });

  // Injected EVM provider (Monad / Robinhood Chain) for the active session.
  const evmProviderRef = useRef<any>(null);
  // Transport connection is distinct from authenticated sign-in. Keep this
  // in memory so failed signing/retries and balance updates cannot recount it.
  const trackedReownConnection = useRef<{ address: string; namespace: string } | null>(null);

  useEffect(() => {
    setArweaveSolanaProvider(isReownConnected && reownNamespace === 'solana' ? reownProvider : undefined);
    return () => setArweaveSolanaProvider(undefined);
  }, [isReownConnected, reownNamespace, reownProvider, reownAddress]);

  const connection = useMemo(() => {
    // We map Reown's network state to our custom connection object so existing RPC calls work
    // By default, Reown is multichain, but LilyPad is primarily Solana right now.
    return new Connection(getSolanaRpcUrl(state.network), 'confirmed');
  }, [state.network]);

  useEffect(() => {
    if (!state.address || !state.isConnected || state.chainType !== 'solana') return;
    let cancelled = false;
    const owner = state.address;
    const network = state.network;
    setState(prev => ({ ...prev, balance: null, balanceError: null }));
    const refresh = async () => {
      if (accountLoading) return;
      try {
        const balance = await requestSolBalance(supabase, owner, network);
        if (!cancelled) setState(prev => ({ ...prev, balance, balanceError: null }));
      } catch (error) {
        if (!cancelled) setState(prev => ({ ...prev, balance: null, balanceError: error instanceof Error ? error.message : 'Balance temporarily unavailable.' }));
      }
    };
    void refresh();
    const interval = setInterval(refresh, 30000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [state.address, state.isConnected, state.chainType, state.network, user, accountLoading]);

  // Accounts are email sign-ins; wallets only connect and sign transactions.
  // Reports whether a real (non-guest) account session is active.
  const ensureSupabaseSession = useCallback(async (): Promise<boolean> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      return !!session && !session.user.is_anonymous;
    } catch (err) {
      console.error('Error checking account session:', err);
      return false;
    }
  }, []);

  // Sync Reown State to our Internal App State
  useEffect(() => {
    let cancelled = false;
    const syncReown = async () => {
      if (isReownConnected && reownAddress && reownNamespace) {
        const namespace = reownNamespace === 'eip155' ? 'eip155' : 'solana';
        const previous = trackedReownConnection.current;
        if (!previous || previous.address !== reownAddress || previous.namespace !== namespace) {
          trackedReownConnection.current = { address: reownAddress, namespace };
          try {
            if (typeof window !== 'undefined') window.__lovableEvents?.track?.('project.wallet_connected', {
              chain: namespace === 'solana' ? 'solana' : reownEvmChain ?? 'unknown', connector: 'reown',
              entry_point: window.location?.pathname.startsWith('/admin') ? 'admin' : 'app',
            });
          } catch { /* Analytics must never prevent a wallet connection. */ }
        }
      } else if (!isReownConnected || !reownAddress) {
        trackedReownConnection.current = null;
      }
      if (isReownConnected && reownAddress && reownNamespace === 'eip155') {
        // EVM session through Reown (Monad, Robinhood Chain, ApeChain, Ethereum).
        evmProviderRef.current = reownEvmProvider ?? null;
        const balance = reownEvmProvider ? await getEvmBalance(reownEvmProvider, reownAddress) : null;
        if (cancelled) return;
        const evmChain: ChainType = reownEvmChain && reownEvmChain !== 'ethereum' ? reownEvmChain : 'monad';
        setState(prev => ({
          ...prev,
          address: reownAddress,
          isConnected: true,
          balance,
          walletType: "reown",
          chainType: evmChain,
          network: 'mainnet' as NetworkType,
          isConnecting: false,
        }));
        try { localStorage.setItem("walletConnected", "true"); } catch {}
        if (evmChain === 'monad' || evmChain === 'robinhood' || evmChain === 'apechain') setStoredChain(evmChain as any);
      } else if (isReownConnected && reownAddress) {
        // Connecting a Solana wallet never prompts for a signature; the
        // account session comes from email sign-in.
        if (cancelled) return;
        setState(prev => ({
          ...prev,
          address: reownAddress,
          isConnected: true,
          walletType: "reown",
          chainType: "solana",
          isConnecting: false
        }));
        try { localStorage.setItem("walletConnected", "true"); } catch {}
      } else {
        // GUARD: Do NOT wipe state for non-Reown wallets (XRPL: crossmark/gem/cold/generated,
        // Joey, Monad injected). Reown's "disconnected" status is irrelevant to those flows —
        // wiping here would log out XRPL users whenever the Reown modal opens/closes
        // (e.g. user cancels a Phantom prompt) and bounce them back to /auth.
        setState(prev => {
          if (prev.walletType && prev.walletType !== "reown") return prev;
          return {
            ...prev,
            address: null,
            isConnected: false,
            balance: null,
            isConnecting: reownStatus === 'connecting'
          };
        });
        if (reownStatus !== 'connecting' && reownStatus !== 'reconnecting') {
          try {
            // Only clear the persisted flag if no non-Reown wallet is currently active.
            // (setState above already preserved non-Reown state.)
          } catch {}
        }
      }
    };
    
    syncReown();
    return () => { cancelled = true; };
  }, [isReownConnected, reownAddress, reownStatus, reownNamespace, reownEvmChain, reownEvmProvider]);

  // Sync Reown's selected network (mainnet / devnet / testnet) into our internal state
  useEffect(() => {
    const next = resolveSolanaNetwork(caipNetwork, {
      mainnet: solana.id, devnet: solanaDevnet.id, testnet: solanaTestnet.id,
    }, adminNetworkAccess);
    if (next) {
      const target = next;
      setState(prev => prev.network === target ? prev : { ...prev, network: target, balance: null, balanceError: null });
      try { localStorage.setItem('solanaNetwork', target); } catch {}
    }
  }, [caipNetwork, adminNetworkAccess]);

  // WATCHDOG: Reown can stay in 'connecting'/'reconnecting' indefinitely when no
  // wallet responds. Every route gates on isConnecting, so that would freeze the
  // whole app on a loader. Force-clear the flag after a short grace period.
  useEffect(() => {
    if (!state.isConnecting) return;
    const t = setTimeout(() => {
      setState(prev => (prev.isConnecting && !prev.isConnected ? { ...prev, isConnecting: false } : prev));
    }, 2500);
    return () => clearTimeout(t);
  }, [state.isConnecting, state.isConnected]);


  // XRPL Connection using Joey Wallet
  const connectXRPL = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isConnecting: true }));
      toast.loading('Connecting to Joey Wallet...', { id: 'xrpl-connect' });

      const result = await connectJoeyWallet();

      try {
        if (typeof window !== 'undefined') window.__lovableEvents?.track?.('project.wallet_connected', {
          chain: 'xrpl', connector: 'joey',
          entry_point: window.location?.pathname.startsWith('/admin') ? 'admin' : 'app',
        });
      } catch { /* Analytics must never prevent a wallet connection. */ }
      
      setState(prev => ({
        ...prev,
        address: result.address,
        isConnected: true,
        isConnecting: false,
        walletType: 'joey',
        chainType: 'xrpl',
      }));

      toast.success('Connected to Joey Wallet', { id: 'xrpl-connect' });
    } catch (error: any) {
      console.error('XRPL connection failed:', error);
      setState(prev => ({ ...prev, isConnecting: false }));
      toast.error(error.message || 'Failed to connect to Joey Wallet', { id: 'xrpl-connect' });
      throw error;
    }
  }, []);
  // Non-custodial XRPL wallets (Crossmark, GemWallet, Cold Storage) — user controls keys.
  const connectXRPLNonCustodial = useCallback(async (provider: XRPLWalletProvider, address?: string, network?: 'mainnet' | 'testnet') => {
    const label = provider === 'crossmark' ? 'Crossmark' : provider === 'gem' ? 'GemWallet' : provider === 'generated' ? 'New XRPL Wallet' : 'Cold Storage';
    try {
      setState(prev => ({ ...prev, isConnecting: true }));
      toast.loading(`Connecting to ${label}...`, { id: 'xrpl-nc' });

      const result = await connectXRPLWallet(provider, address, network);

      try {
        if (typeof window !== 'undefined') window.__lovableEvents?.track?.('project.wallet_connected', {
          chain: 'xrpl', connector: provider,
          entry_point: window.location?.pathname.startsWith('/admin') ? 'admin' : 'app',
        });
      } catch { /* Analytics must never prevent a wallet connection. */ }

      // Ensure a Supabase session exists so profile creation passes RLS
      // (auth.uid() must be non-null for `user_profiles` inserts).
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          const { error } = await supabase.auth.signInAnonymously();
          if (error) console.warn('[XRPL] anon session failed:', error.message);
        }
      } catch (e) {
        console.warn('[XRPL] supabase session bootstrap failed', e);
      }

      setState(prev => ({
        ...prev,
        address: result.address,
        isConnected: true,
        isConnecting: false,
        walletType: provider as any,
        chainType: 'xrpl',
        network: result.network,
      }));
      try { localStorage.setItem('walletConnected', 'true'); } catch {}
      try { localStorage.setItem('xrplNetwork', result.network); } catch {}

      toast.success(`Connected to ${label}`, { id: 'xrpl-nc' });
    } catch (error: any) {
      console.error(`${label} connection failed:`, error);
      setState(prev => ({ ...prev, isConnecting: false }));
      toast.error(error.message || `Failed to connect to ${label}`, { id: 'xrpl-nc' });
      throw error;
    }
  }, []);


  // ---- EVM chains (Monad, Robinhood Chain) -------------------------------
  // One shared path: discover the injected wallet, request an account, then
  // switch (or add) the target network before we mark the wallet connected.
  // Primary path: Reown AppKit (injected wallets via EIP-6963 + WalletConnect QR).
  const connectEvm = useCallback(async (chainId: 'monad' | 'robinhood' | 'apechain') => {
    try {
      await reownSwitchNetwork(REOWN_EVM_NETWORKS[chainId]);
    } catch (e) {
      console.warn('[Reown] pre-select network failed', e);
    }
    setStoredChain(chainId as any);
    if (isReownConnected && reownNamespace === 'eip155') return; // already connected; network switched
    await open({ view: 'Connect', namespace: 'eip155' } as any);
  }, [reownSwitchNetwork, open, isReownConnected, reownNamespace]);

  // Legacy direct-injection path, kept as a fallback for wallets Reown can't see.
  const connectEvmInjected = useCallback(async (chainId: 'monad' | 'robinhood') => {
    const cfg = CHAINS[chainId];
    const net = cfg.networks.mainnet;
    const toastId = `${chainId}-connect`;
    try {
      setState(prev => ({ ...prev, isConnecting: true }));
      toast.loading(`Connecting to ${cfg.name}...`, { id: toastId });

      const result = await connectEvmChain({
        chainId: net.chainId!,
        chainName: `${cfg.name}`,
        rpcUrls: [net.url],
        blockExplorerUrls: net.explorer ? [net.explorer] : undefined,
        nativeCurrency: { name: cfg.symbol, symbol: cfg.symbol, decimals: 18 },
      });

      evmProviderRef.current = result.provider;
      const balance = await getEvmBalance(result.provider, result.address);

      try {
        if (typeof window !== 'undefined') window.__lovableEvents?.track?.('project.wallet_connected', {
          chain: chainId, connector: 'injected',
          entry_point: window.location?.pathname.startsWith('/admin') ? 'admin' : 'app',
        });
      } catch { /* Analytics must never prevent a wallet connection. */ }

      setState(prev => ({
        ...prev,
        address: result.address,
        isConnected: true,
        isConnecting: false,
        balance,
        walletType: 'evm',
        chainType: chainId,
        network: 'mainnet' as NetworkType,
      }));
      try { localStorage.setItem('walletConnected', 'true'); } catch {}
      setStoredChain(chainId);
      toast.success(`Connected to ${cfg.name} with ${result.providerName}`, { id: toastId });
    } catch (error: any) {
      console.error(`${cfg.name} connection failed:`, error);
      setState(prev => ({ ...prev, isConnecting: false }));
      const rejected = error?.code === 4001;
      toast[rejected ? 'info' : 'error'](
        rejected ? 'Connection cancelled' : (error?.message || `Failed to connect to ${cfg.name}`),
        { id: toastId },
      );
      if (!rejected) throw error;
    }
  }, []);

  const connectMonad = useCallback(() => connectEvm('monad'), [connectEvm]);
  const connectRobinhood = useCallback(() => connectEvm('robinhood'), [connectEvm]);
  void connectEvmInjected;

  // ---- Live EVM network detection ----------------------------------------
  // Track the wallet's actual chain so we can block actions on the wrong one.
  const [injectedChainId, setEvmChainId] = useState<number | null>(null);
  const isReownEvm = state.walletType === 'reown' && reownNamespace === 'eip155';
  const evmChainId = isReownEvm ? (Number(reownChainId) || null) : injectedChainId;
  const expectedEvmChainId =
    state.walletType === 'evm' && (state.chainType === 'monad' || state.chainType === 'robinhood')
      ? CHAINS[state.chainType].networks.mainnet.chainId ?? null
      : isReownEvm && (chain.id === 'monad' || chain.id === 'robinhood' || chain.id === 'apechain')
        ? CHAINS[chain.id].networks.mainnet.chainId ?? null
        : null;
  const isWrongNetwork = expectedEvmChainId !== null && evmChainId !== null && evmChainId !== expectedEvmChainId;

  useEffect(() => {
    const provider = evmProviderRef.current;
    if (state.walletType !== 'evm' || !state.isConnected || !provider?.on) {
      setEvmChainId(null);
      return;
    }
    let active = true;
    provider.request({ method: 'eth_chainId' })
      .then((hex: string) => { if (active) setEvmChainId(parseInt(hex, 16)); })
      .catch(() => {});

    const onChain = (hex: string) => {
      const id = parseInt(hex, 16);
      setEvmChainId(id);
      if (expectedEvmChainId !== null && id !== expectedEvmChainId) {
        toast.warning(`Wrong network — switch back to ${CHAINS[state.chainType].name} to continue.`, { id: 'evm-network' });
      } else {
        toast.success(`Back on ${CHAINS[state.chainType].name}`, { id: 'evm-network' });
      }
    };
    const onAccounts = async (accounts: string[]) => {
      const next = accounts?.[0];
      if (!next) {
        evmProviderRef.current = null;
        setState(prev => ({ ...prev, address: null, isConnected: false, balance: null }));
        toast.info('Wallet disconnected');
        return;
      }
      const balance = await getEvmBalance(provider, next);
      setState(prev => ({ ...prev, address: next, balance }));
    };
    provider.on('chainChanged', onChain);
    provider.on('accountsChanged', onAccounts);
    return () => {
      active = false;
      provider.removeListener?.('chainChanged', onChain);
      provider.removeListener?.('accountsChanged', onAccounts);
    };
  }, [state.walletType, state.isConnected, state.chainType, expectedEvmChainId]);

  const switchToExpectedNetwork = useCallback(async () => {
    if (isReownEvm && (chain.id === 'monad' || chain.id === 'robinhood' || chain.id === 'apechain')) {
      await reownSwitchNetwork(REOWN_EVM_NETWORKS[chain.id]);
      return;
    }
    if (state.chainType === 'monad' || state.chainType === 'robinhood') {
      await connectEvm(state.chainType);
    }
  }, [state.chainType, connectEvm, isReownEvm, chain, reownSwitchNetwork]);


  // Main connect function opens Reown AppKit Modal or Joey Wallet
  const connect = useCallback(async (walletType?: WalletType, _chainType?: ChainType) => {
    try {
      if (walletType === "joey") {
        // Connect via Joey Wallet
        await connectXRPL();
      } else {
        // Default to Reown AppKit
        await open();
      }
    } catch (error) {
       console.error("Failed to open wallet connection modal:", error);
       toast.error("Failed to open wallet connection modal");
    }
  }, [open, connectXRPL]);

  const connectWithOAuth = useCallback(async (_provider: OAuthProvider) => {
    // Legacy callers must use the same retry-aware wallet connection path.
    await connect();
  }, [connect]);

  const disconnect = useCallback(async () => {
    try {
      await reownDisconnect();
    } catch (error) {
      console.error("Disconnect error:", error);
    }
    // Clear any in-memory XRPL generated-wallet signer.
    try {
      const { setActiveSigner } = await import('@/lib/xrplGeneratedWallet');
      setActiveSigner(null);
    } catch {}
    
    // Disconnecting a wallet keeps the email account signed in; only guest
    // sessions (used by XRPL wallets) end with the wallet.
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user.is_anonymous) await supabase.auth.signOut();
    } catch {}

    setState(prev => ({
      ...prev,
      address: null,
      isConnected: false,
      isConnecting: false,
      balance: null,
      walletType: null,
      authProvider: undefined,
    }));

    toast.success("Wallet disconnected");
  }, [reownDisconnect]);


  // Mainnet for regular users; admins may switch to devnet/testnet.
  const switchNetwork = useCallback(async (network: NetworkType) => {
    if (state.isTransactionPending) throw new Error('Wait for the current transaction before switching networks.');
    if (network !== 'mainnet' && !areAdminTestNetworksEnabled()) throw new Error('Test networks require a signed-in admin account.');
    const reownNet = network === 'devnet' ? solanaDevnet : network === 'testnet' ? solanaTestnet : solana;
    // The React hook swallows adapter failures; the singleton supports strict failure handling.
    const kit = getReownAppKit();
    await kit.switchNetwork(reownNet, { throwOnFailure: true });
    if (String(kit.getChainId()) !== String(reownNet.id)) {
      throw new Error('The wallet did not switch networks. Try again.');
    }
    setState(prev => (prev.network === network ? prev : { ...prev, network, balance: null }));
    try { localStorage.setItem('solanaNetwork', network); } catch {}
  }, [state.isTransactionPending]);

  // Returns the Reown Solana Provider for Umi/Metaplex hooks
  const getSolanaProviderCallback = useCallback(() => {
    return reownProvider;
  }, [reownProvider]);

  const setTransactionPending = useCallback((pending: boolean) => {
    setState(prev => ({ ...prev, isTransactionPending: pending }));
  }, []);

  const signXRPLTransaction = useCallback(async (txJson: any, network?: 'mainnet' | 'testnet') => {
    try {
      // Resolve XRPL network: explicit arg > stored toggle > current wallet network.
      const net: 'mainnet' | 'testnet' = 'mainnet';

      // Generated (in-browser) wallet: sign locally with the in-memory Wallet.
      if (state.walletType === ('generated' as any)) {
        const { getActiveSigner } = await import('@/lib/xrplGeneratedWallet');
        const signer = getActiveSigner();
        if (!signer) throw new Error('Generated wallet signer not available. Please unlock the wallet again.');
        const signed = signer.sign(txJson);
        return { tx_blob: signed.tx_blob, hash: signed.hash };
      }

      const chainId = net === 'mainnet' ? 'xrpl:mainnet' : 'xrpl:testnet';
      const result = await (await import('@/lib/joeyWalletConnection')).signTransactionWithJoey(txJson, chainId);
      return result;
    } catch (error) {
      console.error('XRPL transaction signing failed:', error);
      throw error;
    }
  }, [state.network, state.walletType]);

  return (
    <WalletContext.Provider
      value={{
        ...state,
        connect,
        connectWithOAuth,
        disconnect,
        switchNetwork,
        getSolanaProvider: getSolanaProviderCallback,
        setTransactionPending,
        ensureSupabaseSession,
        discoveredWallets: [],
        connection,
        connectXRPL,
        connectXRPLNonCustodial,
        connectMonad,
        connectRobinhood,
        evmChainId,
        isWrongNetwork,
        switchToExpectedNetwork,
        signXRPLTransaction,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
};
