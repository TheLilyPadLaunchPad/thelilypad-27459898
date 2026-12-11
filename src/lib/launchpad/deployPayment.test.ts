import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDeployPayment, minimumDeployLamports, SOLANA_SIGNATURE } from '../../../supabase/functions/_shared/deployPayment.ts';
import { estimateDeployCost } from './deployCost';

const collectionId = '11111111-2222-3333-4444-555555555555';
const expected = { creatorAddress: 'creator', treasuryAddress: 'treasury', collectionId, itemsAvailable: 100 };
const payment = (over: { lamports?: number; source?: string; destination?: string; memo?: string; err?: unknown } = {}) => ({
  meta: { err: over.err ?? null },
  transaction: { message: { instructions: [
    { program: 'system', parsed: { type: 'transfer', info: {
      source: over.source ?? 'creator', destination: over.destination ?? 'treasury', lamports: over.lamports ?? 30_000_000 } } },
    { program: 'spl-memo', parsed: over.memo ?? `TheLilyPad:v1:launchpad:deploy_collection:cid=${collectionId.slice(0, 16)}` },
  ] } },
});

test('the fee the app quotes always satisfies the server minimum', () => {
  for (const [items, collectionOnly] of [[0, true], [0, false], [1, false], [10_000, false]] as const) {
    const quoted = estimateDeployCost({ itemsAvailable: items, hiddenSettings: true, collectionOnly });
    assert.ok(Number(quoted.lamports) >= minimumDeployLamports(items));
  }
});

test('a deploy with no payment reference is never accepted', () => {
  for (const missing of ['', 'undefined', 'abc']) assert.equal(SOLANA_SIGNATURE.test(missing), false);
  assert.throws(() => checkDeployPayment(null, expected), /not found/);
});

test('a full payment from the creator to the treasury for this collection is accepted', () => {
  assert.equal(checkDeployPayment(payment(), expected), 30_000_000);
});

test('an underpaid, misdirected, failed or foreign payment is rejected', () => {
  assert.throws(() => checkDeployPayment(payment({ lamports: 1 }), expected), /lower than the deploy fee/);
  assert.throws(() => checkDeployPayment(payment({ destination: 'someone-else' }), expected), /platform treasury/);
  assert.throws(() => checkDeployPayment(payment({ source: 'stranger' }), expected), /platform treasury/);
  assert.throws(() => checkDeployPayment(payment({ err: {} }), expected), /failed/);
  assert.throws(() => checkDeployPayment(payment({ memo: 'TheLilyPad:v1:launchpad:deploy_collection:cid=99999999-9999-99' }), expected), /different collection/);
  assert.throws(() => checkDeployPayment(payment({ memo: 'hello' }), expected), /protocol tag/);
});
