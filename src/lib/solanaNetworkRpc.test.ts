import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSolanaRpcList, getSolanaRpcUrl } from '../config/solana';

test('Solana Testnet uses its own RPC and never falls back to Mainnet', () => {
  assert.deepEqual(getSolanaRpcList('testnet'), ['https://api.testnet.solana.com']);
  assert.equal(getSolanaRpcUrl('testnet'), 'https://api.testnet.solana.com');
  assert.notEqual(getSolanaRpcUrl('testnet'), getSolanaRpcUrl('mainnet'));
});