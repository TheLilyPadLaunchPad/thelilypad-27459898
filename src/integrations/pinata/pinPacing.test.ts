import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PinError, MAX_PIN_ATTEMPTS, MIN_PIN_INTERVAL_MS, createPacer, withPinRetry, pinRetryDelayMs,
  isRetryablePinStatus, loadPinProgress, savePinProgress, contentFingerprint,
} from './pinPacing';

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

test('pacing keeps 1,030 pins under 180 requests a minute', async () => {
  let clock = 0;
  const starts: number[] = [];
  const waitTurn = createPacer(MIN_PIN_INTERVAL_MS, () => clock, async (ms) => { clock += ms; });
  for (let i = 0; i < 1030; i++) { await waitTurn(); starts.push(clock); }
  for (let i = 180; i < starts.length; i++) {
    assert.ok(starts[i] - starts[i - 180] >= 60_000, `more than 180 requests within a minute at ${i}`);
  }
});

test('a "too many requests" answer is retried after a growing wait', async () => {
  const waits: number[] = [];
  let calls = 0;
  const result = await withPinRetry(async () => {
    calls++;
    if (calls < 3) throw new PinError('busy', 429);
    return 'cid';
  }, { sleep: async (ms) => { waits.push(ms); } });
  assert.equal(result, 'cid');
  assert.deepEqual(waits, [pinRetryDelayMs(0), pinRetryDelayMs(1)]);
  assert.ok(waits[1] > waits[0]);
});

test('retries stop after the attempt limit with a message about resuming', async () => {
  let calls = 0;
  await assert.rejects(
    withPinRetry(async () => { calls++; throw new PinError('busy', 429); }, { sleep: async () => {} }),
    /finished images are saved/,
  );
  assert.equal(calls, MAX_PIN_ATTEMPTS);
});

test('a refused upload is not retried', async () => {
  let calls = 0;
  await assert.rejects(withPinRetry(async () => { calls++; throw new PinError('File type not allowed', 400); }, { sleep: async () => {} }), /not allowed/);
  assert.equal(calls, 1);
  assert.equal(isRetryablePinStatus(401), false);
  assert.equal(isRetryablePinStatus(429), true);
});

test('saved pins are reused only for identical file bytes and expire after a week', async () => {
  const store = memoryStore();
  const a = await contentFingerprint(new Uint8Array([1, 2, 3]).buffer);
  const sameSizeOtherBytes = await contentFingerprint(new Uint8Array([1, 2, 4]).buffer);
  assert.notEqual(a, sameSizeOtherBytes);
  savePinProgress(store, 'Frogs_FRG', { [a]: 'bafy1' }, 1_000);
  assert.equal(loadPinProgress(store, 'Frogs_FRG', 2_000)[a], 'bafy1');
  assert.equal(loadPinProgress(store, 'Frogs_FRG', 2_000)[sameSizeOtherBytes], undefined);
  assert.deepEqual(loadPinProgress(store, 'Other', 2_000), {});
  assert.deepEqual(loadPinProgress(store, 'Frogs_FRG', 1_000 + 8 * 24 * 60 * 60 * 1000), {});
});
