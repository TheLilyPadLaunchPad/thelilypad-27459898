import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  base58, ConfirmationPendingError, signatureOutcome, TransactionExpiredError, TransactionFailedError, waitForSignature,
} from '../../../supabase/functions/_shared/confirmSignature.ts';

const RPC = 'https://api.devnet.solana.com';
/** Answers each request from the queue for its method; the last answer repeats. */
function network(answers: Record<string, unknown[]>) {
  return (async (_url: string, init?: RequestInit) => {
    const { method } = JSON.parse(String(init?.body));
    const queue = answers[method];
    const result = queue.length > 1 ? queue.shift() : queue[0];
    return new Response(JSON.stringify({ result }), { status: 200 });
  }) as unknown as typeof fetch;
}
const status = (s: unknown) => ({ value: [s] });

test('a transaction that landed is confirmed, even when asked after its blockhash expired', async () => {
  const fetchImpl = network({ getSignatureStatuses: [status({ err: null, confirmationStatus: 'finalized' })], getBlockHeight: [999] });
  assert.equal(await signatureOutcome(RPC, 'sig', 100, fetchImpl), 'confirmed');
});

test('unknown and still inside its valid blocks is pending, not expired', async () => {
  const fetchImpl = network({ getSignatureStatuses: [status(null)], getBlockHeight: [100] });
  assert.equal(await signatureOutcome(RPC, 'sig', 100, fetchImpl), 'pending');
});

test('unknown after its last valid block is expired; one that landed in the last block is confirmed', async () => {
  assert.equal(await signatureOutcome(RPC, 'sig', 100, network({ getSignatureStatuses: [status(null)], getBlockHeight: [101] })), 'expired');
  const late = network({ getSignatureStatuses: [status(null), status({ err: null, confirmationStatus: 'confirmed' })], getBlockHeight: [101] });
  assert.equal(await signatureOutcome(RPC, 'sig', 100, late), 'confirmed');
});

test('waiting resolves on confirmation and names failure, expiry and timeout apart', async () => {
  const quick = { intervalMs: 1, timeoutMs: 50 };
  await waitForSignature(RPC, 'sig', { ...quick, lastValidBlockHeight: 100, fetchImpl: network({
    getSignatureStatuses: [status(null), status({ err: null, confirmationStatus: 'processed' }), status({ err: null, confirmationStatus: 'confirmed' })], getBlockHeight: [50],
  }) });
  await assert.rejects(waitForSignature(RPC, 'sig', { ...quick, fetchImpl: network({ getSignatureStatuses: [status({ err: { InstructionError: [0, 'Custom'] } })] }) }), TransactionFailedError);
  await assert.rejects(waitForSignature(RPC, 'sig', { ...quick, lastValidBlockHeight: 100, fetchImpl: network({ getSignatureStatuses: [status(null)], getBlockHeight: [101] }) }), TransactionExpiredError);
  await assert.rejects(waitForSignature(RPC, 'sig', { ...quick, lastValidBlockHeight: 100, fetchImpl: network({ getSignatureStatuses: [status(null)], getBlockHeight: [50] }) }), ConfirmationPendingError);
});

test('signature text matches the standard base58 form', () => {
  assert.equal(base58(new Uint8Array([0, 0, 1, 2, 3])), '11Ldp');
  assert.equal(base58(new TextEncoder().encode('Hello World!')), '2NEpo7TZRRrLZSi2U');
});
