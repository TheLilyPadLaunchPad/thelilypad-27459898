import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestWalletHistory } from './walletHistoryRequest';

const client = (wallet: string | null = 'wallet', anonymous = false) => ({
  auth: { getSession: async () => ({ data: { session: { access_token: 'test-token', user: { is_anonymous: anonymous } } } }) },
  rpc: async () => ({ data: wallet ? [{ wallet_address: wallet }] : [], error: null }),
});

test('unlinked wallets never spend provider quota', async () => {
  let calls = 0;
  await assert.rejects(requestWalletHistory(client(null), 'wallet', 'mainnet', 'https://example.test', 'test', async () => { calls++; return new Response('[]'); }), /Approve this wallet link/);
  assert.equal(calls, 0);
});
test('guest history never invokes provider', async () => {
  await assert.rejects(requestWalletHistory(client('wallet', true), 'wallet', 'mainnet', '', '', async () => { throw new Error('must not fetch'); }), /Sign in with your email/);
});
test('test networks never display mainnet results', async () => {
  for (const network of ['devnet', 'testnet']) await assert.rejects(requestWalletHistory(client(), 'wallet', network, '', '', async () => { throw new Error('must not fetch'); }), /Mainnet only/);
});
test('linked wallet explicitly sends account authorization', async () => {
  const result = await requestWalletHistory(client(), 'wallet', 'mainnet', 'https://example.test', 'test', async (_url, options) => {
    assert.equal((options?.headers as Record<string, string>).Authorization, 'Bearer test-token');
    return new Response('[{"signature":"test"}]');
  });
  assert.deepEqual(result, [{ signature: 'test' }]);
});
test('forbidden and provider failures are errors, not empty history', async () => {
  for (const status of [403, 502]) await assert.rejects(requestWalletHistory(client(), 'wallet', 'mainnet', '', '', async () => new Response('{}', { status })), status === 403 ? /Approve this wallet link/ : /temporarily unavailable/);
});