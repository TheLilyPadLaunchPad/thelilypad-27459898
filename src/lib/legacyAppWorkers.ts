const LEGACY_APP_WORKER_PATHS = new Set(['/sw.js', '/dev-sw.js', '/service-worker.js']);

export function isLegacyAppWorker(scriptURL: string, origin: string): boolean {
  try {
    const url = new URL(scriptURL);
    return url.origin === origin && LEGACY_APP_WORKER_PATHS.has(url.pathname);
  } catch {
    return false;
  }
}

/** No update(), reload, or blanket cache deletion: in-progress uploads stay intact. */
export async function cleanupLegacyAppWorkers(
  workers: Pick<ServiceWorkerContainer, 'getRegistrations'>,
  origin: string,
): Promise<void> {
  try {
    const registrations = await workers.getRegistrations();
    await Promise.allSettled(registrations.filter(registration =>
      [registration.active, registration.waiting, registration.installing].some(worker =>
        worker && isLegacyAppWorker(worker.scriptURL, origin),
      ),
    ).map(registration => registration.unregister()));
  } catch (error) {
    console.warn('[app] Could not remove an old app worker:', error);
  }
}