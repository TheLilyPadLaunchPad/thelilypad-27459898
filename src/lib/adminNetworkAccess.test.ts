import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solana, solanaDevnet, solanaTestnet } from '@reown/appkit/networks';
import { getAdminNetworkAccess, setAdminNetworkAccess, resolveSolanaNetwork } from './adminNetworkAccess';

const ids = { mainnet: solana.id, devnet: solanaDevnet.id, testnet: solanaTestnet.id };
test('test network access starts denied and follows verified role updates', () => {
  assert.equal(getAdminNetworkAccess(), false);
  setAdminNetworkAccess(true);
  assert.equal(getAdminNetworkAccess(), true);
  setAdminNetworkAccess(false);
  assert.equal(getAdminNetworkAccess(), false);
});
test('admins adopt the real Reown Solana Devnet ID', () => {
  assert.equal(resolveSolanaNetwork({ ...solanaDevnet, chainNamespace: 'solana' }, ids, true), 'devnet');
});
test('admins adopt the real Reown Solana Testnet ID', () => {
  assert.equal(resolveSolanaNetwork({ ...solanaTestnet, chainNamespace: 'solana' }, ids, true), 'testnet');
});
test('members cannot adopt either Solana test cluster', () => {
  for (const network of [solanaDevnet, solanaTestnet]) {
    assert.equal(resolveSolanaNetwork({ ...network, chainNamespace: 'solana' }, ids, false), 'mainnet');
  }
});
test('other namespaces and unknown networks never change the Solana cluster', () => {
  assert.equal(resolveSolanaNetwork({ id: 143, chainNamespace: 'eip155' }, ids, true), null);
  assert.equal(resolveSolanaNetwork({ id: 'unknown', chainNamespace: 'solana' }, ids, true), null);
});