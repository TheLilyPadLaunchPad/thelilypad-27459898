import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { SupabaseClient } from '@supabase/supabase-js';

// Module mocks must not leak into the app's other tests.
if (process.env['LILYPAD_WALLET_RETRY_TEST_WORKER'] !== '1') {
  test('wallet connection integration checks', () => {
    execFileSync(process.execPath, ['test', import.meta.filename], {
      env: { ...process.env, LILYPAD_WALLET_RETRY_TEST_WORKER: '1' },
      stdio: 'pipe',
    });
  });
} else {
// Load only the test mocking API, not Bun's browser-conflicting global types.
const bunTestModule: string = 'bun:test';
const { mock } = await import(bunTestModule) as {
  mock: { module: (specifier: string, factory: () => Record<string, unknown>) => void };
};
const address = '11111111111111111111111111111111';
let signingCalls = 0;
let modalCalls = 0;
let rejected = false;
let failure = 'Request rejected';
let namespace = 'solana';
let connected = true;
let providerReady = true;
let analyticsEvents: { name: string; properties: Record<string, unknown> }[] = [];
Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  location: { pathname: '/admin' },
  __lovableEvents: { track: (name: string, properties: Record<string, unknown>) => {
    analyticsEvents.push({ name, properties }); return null;
  } },
} });
const provider = {
  publicKey: { toBase58: () => address, toString: () => address },
  signMessage: async () => {
    signingCalls++;
    if (rejected) throw new Error(failure);
    return new Uint8Array(64).fill(7);
  },
};
let accountSession: { user: { is_anonymous: boolean } } | null = null;
const balanceRequests: string[] = [];
let balanceFails = false;
let signOutCalls = 0;
const auth = {
  getSession: async () => ({ data: { session: accountSession } }),
  signOut: async () => { signOutCalls++; accountSession = null; return { error: null }; },
} as unknown as SupabaseClient['auth'];
const open = async () => { modalCalls++; };
const disconnect = async () => {};
let switchFails = false;
let switchNoop = false;
let activeNetworkId = 'solana-mainnet';
let requestedNetwork: unknown;
let adminAccess = false;
const switchNetwork = async (network: { id: string }, options?: { throwOnFailure: boolean }) => {
  requestedNetwork = network;
  assert.deepEqual(options, { throwOnFailure: true });
  if (switchFails) throw new Error('Switch rejected');
  if (!switchNoop) activeNetworkId = network.id;
};
const solanaNetwork = { id: 'solana-mainnet', name: 'Solana', chainNamespace: 'solana' };
const devnetNetwork = { id: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1', name: 'Solana Devnet', chainNamespace: 'solana' };
const testnetNetwork = { id: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2Ns', name: 'Solana Testnet', chainNamespace: 'solana' };
let selectedSolanaNetwork = solanaNetwork;
const evmNetwork = { id: 143, name: 'Monad', chainNamespace: 'eip155' };

// Render the real provider; only wallet/Cloud/RPC boundaries are simulated.
mock.module('@reown/appkit/react', () => ({
  useAppKit: () => ({ open }),
  useDisconnect: () => ({ disconnect }),
  useAppKitAccount: () => ({ address: connected ? address : undefined, isConnected: connected, status: connected ? 'connected' : 'disconnected' }),
  useAppKitProvider: (chainNamespace: string) => ({ walletProvider: chainNamespace === 'solana' && providerReady ? provider : undefined }),
  useAppKitNetwork: () => ({ caipNetwork: namespace === 'solana' ? selectedSolanaNetwork : evmNetwork, chainId: namespace === 'solana' ? selectedSolanaNetwork.id : 143, switchNetwork }),
}));
mock.module('@reown/appkit/networks', () => ({ solana: solanaNetwork, solanaDevnet: devnetNetwork, solanaTestnet: testnetNetwork }));
mock.module('@/integrations/reown/appkit', () => ({ REOWN_EVM_NETWORKS: {}, evmChainKeyFromId: () => 'monad', areAdminTestNetworksEnabled: () => adminAccess,
  getReownAppKit: () => ({ switchNetwork, getChainId: () => activeNetworkId }),
}));
mock.module('@/integrations/supabase/client', () => ({ supabase: { auth, functions: { invoke: async (_name: string, options: { body: { network: string } }) => {
  balanceRequests.push(options.body.network);
  return balanceFails ? { data: null, error: { context: { status: 502 } } } : { data: { lamports: options.body.network === 'testnet' ? 2_000_000_000 : options.body.network === 'devnet' ? 3_000_000_000 : 1_000_000_000 }, error: null };
} } } }));
mock.module('@/hooks/useAccountSession', () => ({ useAccountSession: () => ({ user: accountSession?.user ?? null, loading: false }) }));
mock.module('@/config/solana', () => ({ getSolanaRpcUrl: () => 'https://rpc.invalid' }));
mock.module('@solana/web3.js', () => ({ Connection: class { async getBalance() { return 0; } }, PublicKey: class {} }));
let uploadProvider: unknown;
mock.module('@/integrations/arweave/solanaWalletAdapter', () => ({ setArweaveSolanaProvider: (provider: unknown) => { uploadProvider = provider; } }));
mock.module('./ChainProvider', () => ({ useChain: () => ({ chain: { id: 'solana' } }) }));
mock.module('@/config/chains', () => ({ setStoredChain: () => {}, CHAINS: { solana: { networks: { mainnet: {} } } } }));
mock.module('@/lib/evmWallets', () => ({ getEvmBalance: async () => '0', connectEvmChain: async () => {} }));
mock.module('@/lib/joeyWalletConnection', () => ({ connectJoeyWallet: async () => {}, disconnectJoeyWallet: () => {}, isJoeyWalletConnected: () => false }));
mock.module('@/lib/xrplWalletConnect', () => ({ connectXRPLWallet: async () => {} }));
mock.module('sonner', () => ({ toast: { error: () => {}, success: () => {}, info: () => {}, loading: () => {} } }));
mock.module('@/components/ui/button', () => ({ Button: (props: React.ComponentProps<'button'>) => React.createElement('button', props) }));
mock.module('lucide-react', () => ({ Wallet: () => null }));

const { WalletProvider, useWallet } = await import('./WalletProvider');
const { setAdminNetworkAccess } = await import('../lib/adminNetworkAccess');
const { WalletConnectButton } = await import('../components/WalletConnectButton');
let wallet: ReturnType<typeof useWallet> | undefined;
function Probe() {
  wallet = useWallet();
  return null;
}
const currentWallet = () => {
  assert.ok(wallet);
  return wallet;
};
async function render(children?: React.ReactNode) {
  signingCalls = 0;
  modalCalls = 0;
  analyticsEvents = [];
  wallet = undefined;
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  await act(async () => { renderer = TestRenderer.create(<WalletProvider><Probe />{children}</WalletProvider>); });
  assert.ok(renderer);
  return renderer;
}

test('a Solana wallet connects through Reown without any signature prompt', async () => {
  const renderer = await render();
  try {
    assert.equal(currentWallet().isConnected, true);
    assert.equal(currentWallet().address, address);
    assert.equal(currentWallet().chainType, 'solana');
    assert.equal(signingCalls, 0);
  } finally {
    await act(async () => { renderer.unmount(); });
  }
});

test('uploads receive the active Solana wallet and clear it when disconnected', async () => {
  const renderer = await render();
  try {
    assert.equal(uploadProvider, provider);
    connected = false;
    await act(async () => { renderer.update(<WalletProvider><Probe /></WalletProvider>); });
    assert.equal(uploadProvider, undefined);
  } finally {
    connected = true;
    await act(async () => { renderer.unmount(); });
  }
});

test('a connected wallet alone is not an account session', async () => {
  accountSession = null;
  const renderer = await render();
  try {
    assert.equal(await currentWallet().ensureSupabaseSession(), false);
    accountSession = { user: { is_anonymous: true } };
    assert.equal(await currentWallet().ensureSupabaseSession(), false);
    accountSession = { user: { is_anonymous: false } };
    assert.equal(await currentWallet().ensureSupabaseSession(), true);
  } finally {
    accountSession = null;
    await act(async () => { renderer.unmount(); });
  }
});

test('disconnecting the wallet keeps the email account signed in but ends guest sessions', async () => {
  const renderer = await render();
  try {
    signOutCalls = 0;
    accountSession = { user: { is_anonymous: false } };
    await act(async () => { await currentWallet().disconnect(); });
    assert.equal(signOutCalls, 0);
    accountSession = { user: { is_anonymous: true } };
    await act(async () => { await currentWallet().disconnect(); });
    assert.equal(signOutCalls, 1);
  } finally {
    accountSession = null;
    await act(async () => { renderer.unmount(); });
  }
});

test('disconnected wallets open Reown', async () => {
  connected = false;
  const renderer = await render(<WalletConnectButton />);
  try {
    await act(async () => { renderer.root.findByType('button').props.onClick(); });
    assert.equal(signingCalls, 0);
    assert.equal(modalCalls, 1);
    assert.equal(currentWallet().isConnected, false);
  } finally {
    connected = true;
    await act(async () => { renderer.unmount(); });
  }
});

test('wallet connection is counted once and never includes the address', async () => {
  const renderer = await render();
  try {
    await act(async () => { renderer.update(<WalletProvider><Probe /></WalletProvider>); });
    assert.deepEqual(analyticsEvents, [{ name: 'project.wallet_connected', properties: { chain: 'solana', connector: 'reown', entry_point: 'admin' } }]);
    assert.equal(JSON.stringify(analyticsEvents).includes(address), false);
  } finally {
    await act(async () => { renderer.unmount(); });
  }
});

test('admin verification arriving after Reown adopts its existing Devnet selection', async () => {
  selectedSolanaNetwork = devnetNetwork;
  const renderer = await render();
  try {
    assert.equal(currentWallet().network, 'mainnet');
    await act(async () => { adminAccess = true; setAdminNetworkAccess(true); });
    assert.equal(currentWallet().network, 'devnet');
    await act(async () => { adminAccess = false; setAdminNetworkAccess(false); });
    assert.equal(currentWallet().network, 'mainnet');
  } finally {
    selectedSolanaNetwork = solanaNetwork;
    await act(async () => { renderer.unmount(); });
  }
});

test('a rejected admin switch does not change the app cluster and can be retried', async () => {
  adminAccess = true;
  setAdminNetworkAccess(true);
  const renderer = await render();
  try {
    switchFails = true;
    await assert.rejects(currentWallet().switchNetwork('testnet'), /Switch rejected/);
    assert.equal(currentWallet().network, 'mainnet');
    switchFails = false;
    switchNoop = true;
    await assert.rejects(currentWallet().switchNetwork('testnet'), /did not switch/);
    assert.equal(currentWallet().network, 'mainnet');
    switchNoop = false;
    await act(async () => { await currentWallet().switchNetwork('testnet'); });
    assert.equal(requestedNetwork, testnetNetwork);
    assert.equal(currentWallet().network, 'testnet');
    await act(async () => { currentWallet().setTransactionPending(true); });
    await assert.rejects(currentWallet().switchNetwork('mainnet'), /current transaction/);
  } finally {
    switchFails = false;
    switchNoop = false;
    activeNetworkId = solanaNetwork.id;
    adminAccess = false;
    await act(async () => { setAdminNetworkAccess(false); renderer.unmount(); });
  }
});

test('members cannot request Devnet or Testnet', async () => {
  const renderer = await render();
  try {
    await assert.rejects(currentWallet().switchNetwork('devnet'), /admin account/);
    await assert.rejects(currentWallet().switchNetwork('testnet'), /admin account/);
    assert.equal(currentWallet().network, 'mainnet');
  } finally {
    await act(async () => { renderer.unmount(); });
  }
});

test('connected admin balances read Testnet and Devnet rather than mainnet', async () => {
  accountSession = { access_token: 'synthetic', user: { is_anonymous: false } } as typeof accountSession;
  adminAccess = true;
  setAdminNetworkAccess(true);
  selectedSolanaNetwork = testnetNetwork;
  const renderer = await render();
  try {
    assert.equal(currentWallet().network, 'testnet');
    assert.equal(currentWallet().balance, '2.0000');
    await act(async () => { await currentWallet().switchNetwork('devnet'); });
    assert.equal(currentWallet().balance, '3.0000');
    assert.equal(balanceRequests.at(-1), 'devnet');
  } finally {
    accountSession = null;
    selectedSolanaNetwork = solanaNetwork;
    adminAccess = false;
    await act(async () => { setAdminNetworkAccess(false); renderer.unmount(); });
  }
});

test('failed balance lookup never presents zero as a confirmed balance', async () => {
  accountSession = { access_token: 'synthetic', user: { is_anonymous: false } } as typeof accountSession;
  balanceFails = true;
  const renderer = await render();
  try {
    assert.equal(currentWallet().isConnected, true);
    assert.equal(currentWallet().balance, null);
    assert.match(currentWallet().balanceError ?? '', /temporarily unavailable/);
  } finally {
    accountSession = null;
    balanceFails = false;
    await act(async () => { renderer.unmount(); });
  }
});
}
