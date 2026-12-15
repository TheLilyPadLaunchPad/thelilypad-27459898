/**
 * Remembers a deploy fee the creator has already sent, so a launch that stopped
 * before the server could confirm it retries with the same payment instead of
 * charging again. Kept per collection and network on this device.
 */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const key = (collectionId: string, network: string) => `lilypad:deploy-payment:${network}:${collectionId}`;
const defaultStore = (): Store | null => {
    try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

export function savePendingDeployPayment(
    collectionId: string, network: string, signature: string, store: Store | null = defaultStore(), now = Date.now(),
): void {
    if (!collectionId || !signature) return;
    try { store?.setItem(key(collectionId, network), JSON.stringify({ signature, savedAt: now })); } catch { /* storage full or blocked */ }
}

export function loadPendingDeployPayment(
    collectionId: string, network: string, store: Store | null = defaultStore(), now = Date.now(),
): string | null {
    try {
        const raw = store?.getItem(key(collectionId, network));
        if (!raw) return null;
        const saved = JSON.parse(raw);
        if (typeof saved?.signature !== 'string' || now - Number(saved.savedAt) > MAX_AGE_MS) return null;
        return saved.signature;
    } catch { return null; }
}

export function clearPendingDeployPayment(collectionId: string, network: string, store: Store | null = defaultStore()): void {
    try { store?.removeItem(key(collectionId, network)); } catch { /* ignore */ }
}

/**
 * A failed launch keeps its payment for the next attempt only when the server
 * never ruled on it: it could not reach Solana to confirm it, or never answered.
 * Once the server has accepted, rejected or refunded the payment it is not reused.
 */
export function keepPaymentForRetry(error: { paymentUnverified?: boolean; phase?: string } | null | undefined): boolean {
    return error?.paymentUnverified === true || !error?.phase;
}
