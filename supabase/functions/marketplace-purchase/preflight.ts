/**
 * Checks run before a buyer is asked to pay, so a sale that the network would
 * refuse is stopped while it still costs nothing. The same rules apply on
 * Mainnet and Devnet, which is what makes a Devnet test meaningful.
 */

/** Smallest balance a plain Solana wallet may hold; a payout that leaves less is refused by the network. */
export const RENT_EXEMPT_MIN_LAMPORTS = 890_880n;

export interface Payout { role: string; address: string; lamports: bigint }

/**
 * Returns the first payout the network would refuse because the receiving
 * wallet would end up below the minimum balance, else null.
 */
export function blockedPayout(payouts: Payout[], balances: Record<string, bigint>): Payout | null {
  const incoming = new Map<string, bigint>();
  for (const p of payouts) incoming.set(p.address, (incoming.get(p.address) ?? 0n) + p.lamports);
  for (const p of payouts) {
    const after = (balances[p.address] ?? 0n) + (incoming.get(p.address) ?? 0n);
    if (after < RENT_EXEMPT_MIN_LAMPORTS) return p;
  }
  return null;
}

/** What to tell the buyer when a payout cannot land. */
export function blockedPayoutMessage(payout: Payout, network: "mainnet" | "devnet"): { error: string; status: number } {
  if (payout.role === "platform") {
    return network === "devnet"
      ? { status: 503, error: `The marketplace fee wallet is empty on Devnet, so the network would refuse this payment. Send a little Devnet SOL to ${payout.address} and try again.` }
      : { status: 503, error: "Purchases are paused for a moment while the marketplace is topped up. Please try again shortly." };
  }
  const who = payout.role === "royalty" ? "creator" : "seller";
  return { status: 409, error: `This price is too low for the network to pay the ${who}'s share into an empty wallet. The seller needs to relist at a higher price.` };
}

/** True when the NFT is locked (frozen or staked) and cannot change hands. */
export function isFrozenAsset(asset: { freezeDelegate?: { frozen?: boolean }; permanentFreezeDelegate?: { frozen?: boolean } } | null | undefined): boolean {
  return !!(asset?.freezeDelegate?.frozen || asset?.permanentFreezeDelegate?.frozen);
}

export const FROZEN_MESSAGE = "This NFT is locked (frozen or staked), so it can't be sold until it's unlocked.";
