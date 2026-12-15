// One-release cleanup for the retired app-shell worker; keep messaging caches.
function isWorkboxCacheForThisRegistration(name) {
  const hasWorkboxBucket = /(^|-)precache-v\d+-|(^|-)runtime-|(^|-)googleAnalytics-/.test(name);
  return hasWorkboxBucket && name.endsWith(self.registration.scope);
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  try {
    const names = await caches.keys();
    await Promise.allSettled(names.filter(isWorkboxCacheForThisRegistration).map(name => caches.delete(name)));
    // Do not navigate or claim open tabs: an upload or wallet prompt may be active.
  } finally {
    await self.registration.unregister();
  }
})()));