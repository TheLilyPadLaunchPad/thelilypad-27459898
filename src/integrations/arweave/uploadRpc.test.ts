import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveUploadRpc } from './uploadRpc';

test('mainnet upload funding avoids the browser-forbidden endpoint', () => {
  assert.equal(resolveUploadRpc('mainnet', 'https://api.mainnet-beta.solana.com'), 'https://solana-rpc.publicnode.com');
});
test('upload funding preserves an explicitly configured compatible endpoint', () => {
  assert.equal(resolveUploadRpc('mainnet', 'https://solana-rpc.publicnode.com'), 'https://solana-rpc.publicnode.com');
});
test('upload funding never switches test networks to mainnet', () => {
  assert.equal(resolveUploadRpc('devnet', 'https://api.devnet.solana.com'), 'https://api.devnet.solana.com');
  assert.equal(resolveUploadRpc('testnet', 'https://api.testnet.solana.com'), 'https://api.testnet.solana.com');
});