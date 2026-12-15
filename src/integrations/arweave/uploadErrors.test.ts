import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UploadError, describeUploadError, fundingShortfall, insufficientSolError, isRetryableUploadError,
  unsupportedNetworkError, uploadFailureMessage, FUNDING_FEE_LAMPORTS, WALLET_RENT_MIN_LAMPORTS,
} from './uploadErrors';

test('an empty wallet is short by the payment, fee and minimum wallet balance', () => {
  assert.equal(fundingShortfall(0n, 100_000n), 100_000n + FUNDING_FEE_LAMPORTS + WALLET_RENT_MIN_LAMPORTS);
});
test('a wallet that covers the payment and stays above the minimum is not short', () => {
  assert.equal(fundingShortfall(2_000_000n, 100_000n), null);
});
test('a wallet that would be left below the minimum is short even though it covers the payment', () => {
  assert.notEqual(fundingShortfall(200_000n, 100_000n), null);
});
test('a wallet emptied exactly by the payment is allowed', () => {
  assert.equal(fundingShortfall(105_000n, 100_000n), null);
});
test('a Devnet shortfall names both amounts, the network and the faucet', () => {
  const error = insufficientSolError('devnet', 0n, 995_880n);
  assert.match(error.message, /has 0 SOL on Devnet/);
  assert.match(error.message, /about 0\.000995 SOL/);
  assert.match(error.message, /faucet\.solana\.com/);
  assert.equal(isRetryableUploadError(error), false);
});
test('a Mainnet shortfall does not send creators to the test faucet', () => {
  assert.doesNotMatch(insufficientSolError('mainnet', 0n, 1_000_000n).message, /faucet/);
});
test('a declined wallet request is explained and never retried', () => {
  const raw = Object.assign(new Error('User rejected the request.'), { code: 4001 });
  const error = describeUploadError(raw, 'devnet') as UploadError;
  assert.equal(error.kind, 'rejected');
  assert.match(error.message, /declined the request in your wallet/);
  assert.equal(isRetryableUploadError(error), false);
});
test('an unconfirmed payment keeps its reference and is not sent again', () => {
  const sig = '5La7rbaBi9vsDGLofo6G7DwF9PWJvpVxMCoy42ACvGAycDx1TRH93dqFqnvUAd2PN5aRc4ApLjPg3VrGL61ZQcHf';
  const error = describeUploadError(new Error(`failed to post funding tx - ${sig} - keep this id! \n - HTTP Error: 400 Confirmed tx not found`), 'devnet') as UploadError;
  assert.equal(error.kind, 'funding_unconfirmed');
  assert.ok(error.message.includes(sig));
  assert.equal(isRetryableUploadError(error), false);
});
test('a blocked balance lookup is reported as a connection problem and may be retried', () => {
  const error = describeUploadError(new Error('failed to get balance of account X: Error: 403 : {"message":"Access forbidden"}'), 'mainnet') as UploadError;
  assert.equal(error.kind, 'network_unreachable');
  assert.match(error.message, /Solana Mainnet/);
  assert.equal(isRetryableUploadError(error), true);
});
test('Testnet paid uploads point creators to Devnet', () => {
  assert.match(unsupportedNetworkError().message, /Switch your network to Devnet/);
});
test('unrecognised failures pass through unchanged and stay retryable', () => {
  const raw = new Error('gateway hiccup');
  assert.equal(describeUploadError(raw, 'devnet'), raw);
  assert.equal(isRetryableUploadError(raw), true);
});
test('screens show the specific reason when known and their own wording otherwise', () => {
  assert.match(uploadFailureMessage(unsupportedNetworkError(), 'Upload failed'), /Devnet/);
  assert.equal(uploadFailureMessage(new Error('boom'), 'Upload failed'), 'Upload failed');
});
