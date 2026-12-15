/**
 * Pacing, retry and resume rules for IPFS pinning.
 *
 * The pinning service limits how many requests it accepts per minute, so
 * large collections are spaced out, retried with growing waits when the
 * service says "too many requests", and resumable when a run is interrupted.
 */

/** Stay under the pinning service's ~180 requests a minute. */
export const MIN_PIN_INTERVAL_MS = 400;
export const MAX_PIN_ATTEMPTS = 6;
const RETRY_BASE_MS = 3_000;
const RETRY_MAX_MS = 60_000;
const PROGRESS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PROGRESS_KEY = (key: string) => `lilypad:pin-progress:${key}`;

export class PinError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'PinError';
  }
}

/** Busy or briefly unavailable responses are worth another try; a refusal is not. */
export function isRetryablePinStatus(status: number | undefined): boolean {
  return status === undefined || status === 429 || status === 502 || status === 503 || status === 504;
}

export function pinRetryDelayMs(attempt: number): number {
  return Math.min(RETRY_BASE_MS * 2 ** attempt, RETRY_MAX_MS);
}

type Sleep = (ms: number) => Promise<void>;
const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Spaces request starts at least `intervalMs` apart, in call order. */
export function createPacer(intervalMs = MIN_PIN_INTERVAL_MS, now: () => number = Date.now, sleep: Sleep = realSleep) {
  let nextSlot = 0;
  return async function waitTurn(): Promise<void> {
    const start = Math.max(now(), nextSlot);
    nextSlot = start + intervalMs;
    const wait = start - now();
    if (wait > 0) await sleep(wait);
  };
}

/** Runs one pin request, waiting and retrying while the service is busy. */
export async function withPinRetry<T>(
  request: () => Promise<T>,
  options: { sleep?: Sleep; onWait?: (seconds: number, attempt: number) => void } = {},
): Promise<T> {
  const sleep = options.sleep ?? realSleep;
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      const status = error instanceof PinError ? error.status : undefined;
      const retryable = error instanceof PinError ? isRetryablePinStatus(status) : false;
      if (!retryable || attempt >= MAX_PIN_ATTEMPTS - 1) {
        if (status === 429) {
          throw new PinError('The image storage service is receiving too many requests right now. Your finished images are saved — wait a minute and press launch again to continue where it stopped.', 429);
        }
        throw error;
      }
      const delay = pinRetryDelayMs(attempt);
      options.onWait?.(Math.round(delay / 1000), attempt + 1);
      await sleep(delay);
    }
  }
}

// ───────────────────────────── Resume ─────────────────────────────

export interface PinProgressStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface SavedPins { updatedAt: number; pins: Record<string, string> }

/** Finished pins of an earlier run, keyed by file content fingerprint. */
export function loadPinProgress(store: PinProgressStore | undefined, key: string, now = Date.now()): Record<string, string> {
  if (!store) return {};
  try {
    const raw = store.getItem(PROGRESS_KEY(key));
    if (!raw) return {};
    const saved = JSON.parse(raw) as SavedPins;
    if (!saved?.pins || typeof saved.updatedAt !== 'number' || now - saved.updatedAt > PROGRESS_TTL_MS) return {};
    return saved.pins;
  } catch {
    return {};
  }
}

export function savePinProgress(store: PinProgressStore | undefined, key: string, pins: Record<string, string>, now = Date.now()): void {
  if (!store) return;
  try {
    store.setItem(PROGRESS_KEY(key), JSON.stringify({ updatedAt: now, pins } satisfies SavedPins));
  } catch {
    /* storage full or unavailable: the run continues, it just cannot resume */
  }
}

export function clearPinProgress(store: PinProgressStore | undefined, key: string): void {
  try { store?.removeItem(PROGRESS_KEY(key)); } catch { /* noop */ }
}

/** Fingerprint of a file's exact bytes, so a saved pin is only reused for the same image. */
export async function contentFingerprint(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  let hex = '';
  for (let i = 0; i < 16; i++) hex += digest[i].toString(16).padStart(2, '0');
  return `${hex}:${bytes.byteLength}`;
}
