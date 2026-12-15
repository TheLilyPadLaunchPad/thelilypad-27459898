import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RpcUnavailableError, findTransaction, pickSolanaRpc, solanaRpcCall, solanaRpcEndpoints, solanaRpcHeaders,
} from '../../../supabase/functions/_shared/solanaRpc.ts';

const reply = (status: number, text: string) => new Response(text, { status });
const endpoints = solanaRpcEndpoints('devnet', 'KEY');

test('restricted provider gets the approved origin, public endpoint does not', () => {
  assert.deepEqual(solanaRpcHeaders(endpoints[0]), { Origin: 'https://th3lilypad.com' });
  assert.deepEqual(solanaRpcHeaders(endpoints[1]), {});
  assert.deepEqual(solanaRpcEndpoints('mainnet', null), ['https://api.mainnet-beta.solana.com']);
});

test('a plain-text Forbidden falls back to the public endpoint instead of breaking JSON parsing', async () => {
  const seen: Array<Record<string, string>> = [];
  const { body, endpoint } = await solanaRpcCall(endpoints, 'getTransaction', ['sig'], async (url, init) => {
    seen.push(init?.headers as Record<string, string>);
    return url.includes('helius') ? reply(403, 'Forbidden') : reply(200, '{"result":{"slot":1}}');
  });
  assert.equal(endpoint, 'https://api.devnet.solana.com');
  assert.equal(body.result.slot, 1);
  assert.equal(seen[0].Origin, 'https://th3lilypad.com');
});

test('when every endpoint refuses, the error is an outage and hides the API key', async () => {
  await assert.rejects(
    solanaRpcCall(endpoints, 'getTransaction', ['sig'], async () => reply(403, 'Forbidden')),
    (e: unknown) => e instanceof RpcUnavailableError && e.status === 403 && !e.message.includes('KEY'),
  );
  await assert.rejects(pickSolanaRpc(endpoints, async () => { throw new Error('offline'); }), RpcUnavailableError);
});

test('a payment that is not readable yet is retried, then reported as missing', async () => {
  let calls = 0;
  const found = await findTransaction(endpoints, 'sig', {
    delayMs: 0,
    fetchImpl: async () => reply(200, ++calls < 3 ? '{"result":null}' : '{"result":{"meta":{"err":null}}}'),
  });
  assert.deepEqual(found, { meta: { err: null } });
  assert.equal(calls, 3);
  assert.equal(await findTransaction(endpoints, 'sig', { attempts: 2, delayMs: 0, fetchImpl: async () => reply(200, '{"result":null}') }), null);
});
