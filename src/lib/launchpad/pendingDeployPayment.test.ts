import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPendingDeployPayment, keepPaymentForRetry, loadPendingDeployPayment, savePendingDeployPayment,
} from './pendingDeployPayment';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

test('a sent deploy fee is reused for the same collection and network only', () => {
  const store = memory();
  savePendingDeployPayment('col-1', 'devnet', 'SIG', store, 1000);
  assert.equal(loadPendingDeployPayment('col-1', 'devnet', store, 2000), 'SIG');
  assert.equal(loadPendingDeployPayment('col-1', 'mainnet', store, 2000), null);
  assert.equal(loadPendingDeployPayment('col-2', 'devnet', store, 2000), null);
  clearPendingDeployPayment('col-1', 'devnet', store);
  assert.equal(loadPendingDeployPayment('col-1', 'devnet', store, 2000), null);
});

test('a saved payment expires after a week', () => {
  const store = memory();
  savePendingDeployPayment('col-1', 'devnet', 'SIG', store, 0);
  assert.equal(loadPendingDeployPayment('col-1', 'devnet', store, 8 * 24 * 60 * 60 * 1000), null);
});

test('only an unconfirmed payment is kept for the retry', () => {
  assert.equal(keepPaymentForRetry({ phase: 'verify-payment', paymentUnverified: true }), true);
  assert.equal(keepPaymentForRetry({}), true);
  assert.equal(keepPaymentForRetry({ phase: 'verify-payment' }), false);
  assert.equal(keepPaymentForRetry({ phase: 'create-collection' }), false);
});
