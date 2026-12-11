// Pure rules for the creator's deploy fee. No runtime-specific imports so the
// project's tests can load this file. Keep the rent figures in step with
// src/lib/launchpad/deployCost.ts (hidden-settings estimate).

const LAMPORTS_PER_SOL = 1_000_000_000;
const RENT_COLLECTION_SOL = 0.003;
const RENT_CM_HIDDEN_SOL = 0.012;
const RENT_CANDY_GUARD_SOL = 0.0023;
const SAFETY_BUFFER_SOL = 0.002;
const PLATFORM_DEPLOY_FEE_BPS = 1500;
const MEMO_TAG = "TheLilyPad:v1:launchpad:deploy_collection";

export const SOLANA_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

/** Lowest fee the app ever quotes for a deploy of this size (1% rounding tolerance). */
export function minimumDeployLamports(itemsAvailable: number): number {
  const rent = RENT_COLLECTION_SOL + SAFETY_BUFFER_SOL +
    (itemsAvailable > 0 ? RENT_CM_HIDDEN_SOL + RENT_CANDY_GUARD_SOL : 0);
  const total = rent + (rent * PLATFORM_DEPLOY_FEE_BPS) / 10000;
  return Math.floor(total * LAMPORTS_PER_SOL * 0.99);
}

/**
 * Checks a jsonParsed payment transaction. Returns the lamports paid, or throws
 * with the reason the payment cannot fund this deploy.
 */
export function checkDeployPayment(
  // deno-lint-ignore no-explicit-any
  tx: any,
  expected: { creatorAddress: string; treasuryAddress: string; collectionId: string; itemsAvailable: number },
): number {
  if (!tx) throw new Error("Pre-payment transaction not found on-chain");
  if (tx.meta?.err) throw new Error("Pre-payment transaction failed on-chain");
  // deno-lint-ignore no-explicit-any
  const ixs: any[] = tx.transaction?.message?.instructions || [];
  const memoIx = ixs.find((i) => i.programId === "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr" || i.program === "spl-memo");
  const memo = String(memoIx?.parsed || memoIx?.data || "");
  if (!memo.includes(MEMO_TAG)) throw new Error("Pre-payment memo missing protocol tag");
  // The memo names the collection the fee was paid for, so it cannot fund a different one.
  if (!memo.includes(`cid=${expected.collectionId.slice(0, 16)}`)) {
    throw new Error("Pre-payment was made for a different collection");
  }
  let paid = 0;
  for (const i of ixs) {
    if (i.program !== "system" || i.parsed?.type !== "transfer") continue;
    const info = i.parsed.info;
    if (String(info.source) !== expected.creatorAddress) continue;
    if (String(info.destination) !== expected.treasuryAddress) continue;
    paid += Number(info.lamports) || 0;
  }
  if (paid <= 0) throw new Error("Pre-payment was not sent from the creator wallet to the platform treasury");
  if (paid < minimumDeployLamports(expected.itemsAvailable)) throw new Error("Pre-payment is lower than the deploy fee");
  return paid;
}
