import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isKnownBalanceLow } from './walletBalance';
describe('wallet balance gating', () => {
  it('never blocks a purchase or mint on an unavailable balance', () => {
    for (const balance of [null, undefined, '', 'unavailable', NaN]) assert.equal(isKnownBalanceLow(balance, 2), false);
  });
  it('still blocks a known insufficient balance including actual zero', () => {
    for (const balance of [0, '0', '0.25']) assert.equal(isKnownBalanceLow(balance, 1), true);
  });
  it('allows sufficient balances and free purchases', () => {
    assert.equal(isKnownBalanceLow('1', 1), false);
    assert.equal(isKnownBalanceLow('2', 1), false);
    assert.equal(isKnownBalanceLow(0, 0), false);
  });
});
