/** Manifest-only installation has no update worker or update timer. */
export const usePWAUpdate = () => ({
  needRefresh: false,
  offlineReady: false,
  updateServiceWorker: async () => {},
  dismissUpdate: () => {},
});
