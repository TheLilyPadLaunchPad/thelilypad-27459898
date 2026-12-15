import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupLegacyAppWorkers, isLegacyAppWorker } from './legacyAppWorkers';

test('matches legacy preview workers, but never messaging or other origins', () => {
  const origin = 'https://example.lovableproject.com';
  assert.equal(isLegacyAppWorker(`${origin}/dev-sw.js?dev-sw`, origin), true);
  assert.equal(isLegacyAppWorker(`${origin}/sw.js`, origin), true);
  assert.equal(isLegacyAppWorker(`${origin}/firebase-messaging-sw.js`, origin), false);
  assert.equal(isLegacyAppWorker('https://other.example/sw.js', origin), false);
});

test('unregisters the old worker without updating it and preserves messaging', async () => {
  const removed: string[] = [];
  const origin = 'https://example.lovableproject.com';
  const make = (path: string, reject = false) => ({
    active: { scriptURL: origin + path },
    unregister: async () => { removed.push(path); if (reject) throw new Error('gone'); return true; },
    update: () => { throw new Error('must not update deleted scripts'); },
  }) as unknown as ServiceWorkerRegistration;
  await cleanupLegacyAppWorkers({ getRegistrations: async () => [
    make('/dev-sw.js?dev-sw', true), make('/sw.js'), make('/firebase-messaging-sw.js'),
  ] }, origin);
  assert.deepEqual(removed.sort(), ['/dev-sw.js?dev-sw', '/sw.js']);
});

test('registration lookup failures never become unhandled rejections', async () => {
  await assert.doesNotReject(cleanupLegacyAppWorkers({
    getRegistrations: async () => { throw new Error('browser disabled workers'); },
  }, 'https://example.com'));
});