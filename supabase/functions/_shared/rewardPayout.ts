// SOL reward payouts to the trading leaderboard's top wallets. Pure rules with
// no runtime-specific imports, so the project's tests can load this file.

export type PayoutNetwork = "mainnet" | "devnet";

/** How many of the leaderboard's top traders share each payout. */
export const REWARD_WINNERS = 10;
/** The leaderboard and each payout cover the last 30 days of verified trading. */
export const REWARD_PERIOD_DAYS = 30;
/** Smallest share worth sending; also keeps a brand-new wallet above the network's minimum balance. */
export const MIN_SHARE_LAMPORTS = 1_000_000n;
export const LAMPORTS_PER_SOL = 1_000_000_000n;
/** Real payouts leave from the reward pool wallet. */
export const DEFAULT_REWARD_POOL_WALLET = "CRg5KBtoxtHPmHcGDMiCqPrCLe8edKTiUyaHHowYhyvV";

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Exact SOL-to-lamports conversion from the text an admin typed; null when it is not a positive amount. */
export function solToLamports(value: string): bigint | null {
  const text = String(value).trim();
  if (!/^\d{1,9}(\.\d{1,9})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const lamports = BigInt(whole) * LAMPORTS_PER_SOL + BigInt(fraction.padEnd(9, "0"));
  return lamports > 0n ? lamports : null;
}

export const lamportsToSol = (lamports: bigint | number | string): string => {
  const value = BigInt(lamports);
  const fraction = (value % LAMPORTS_PER_SOL).toString().padStart(9, "0").replace(/0+$/, "");
  return `${value / LAMPORTS_PER_SOL}${fraction ? `.${fraction}` : ""}`;
};

/**
 * Splits a payout among the winners in proportion to how much each traded. The
 * first place absorbs any rounding remainder, so the shares always add up to
 * the total exactly.
 */
export function splitPayout(totalLamports: bigint, volumes: number[]): bigint[] {
  if (volumes.length === 0 || totalLamports <= 0n) return [];
  // Volumes are compared to a millionth of a coin, which is finer than any trade.
  const weights = volumes.map((v) => BigInt(Math.max(Math.round((Number(v) || 0) * 1_000_000), 0)));
  const weightSum = weights.reduce((a, b) => a + b, 0n);
  if (weightSum === 0n) return [];
  const shares = weights.map((w) => (totalLamports * w) / weightSum);
  shares[0] += totalLamports - shares.reduce((a, b) => a + b, 0n);
  return shares;
}

/**
 * Shares the payout by volume, leaving out the lowest-ranked winners whose
 * share would be too small to send; what they would have received is shared
 * among the rest.
 */
export function planPayout(totalLamports: bigint, winners: Winner[]): { paid: (Winner & { lamports: string })[]; tooSmall: Winner[] } {
  let kept = winners.slice();
  let shares = splitPayout(totalLamports, kept.map((w) => w.weighted_volume));
  while (kept.length > 0 && shares.some((s) => s < MIN_SHARE_LAMPORTS)) {
    kept = kept.slice(0, -1);
    shares = splitPayout(totalLamports, kept.map((w) => w.weighted_volume));
  }
  return {
    paid: kept.map((w, i) => ({ ...w, lamports: shares[i].toString() })),
    tooSmall: winners.slice(kept.length),
  };
}

export interface LeaderboardRow {
  user_id: string;
  weighted_volume: number | string;
  wallet_address: string | null;
}
export interface Winner { rank: number; user_id: string; wallet_address: string; weighted_volume: number }
export type SkipReason = "no_linked_wallet" | "approving_admin" | "duplicate_wallet" | "share_too_small";

/**
 * Walks the leaderboard from the top and keeps the first traders who can be
 * paid: a proven Solana wallet on their account, and not the admin deciding
 * the payout (nobody approves a payment to themselves).
 */
export function pickWinners(rows: LeaderboardRow[], approverUserId: string): { winners: Winner[]; skipped: { user_id: string; reason: SkipReason }[] } {
  const winners: Winner[] = [];
  const skipped: { user_id: string; reason: SkipReason }[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (winners.length >= REWARD_WINNERS) break;
    if (row.user_id === approverUserId) { skipped.push({ user_id: row.user_id, reason: "approving_admin" }); continue; }
    const wallet = row.wallet_address ?? "";
    if (!SOLANA_ADDRESS.test(wallet)) { skipped.push({ user_id: row.user_id, reason: "no_linked_wallet" }); continue; }
    if (seen.has(wallet)) { skipped.push({ user_id: row.user_id, reason: "duplicate_wallet" }); continue; }
    seen.add(wallet);
    winners.push({ rank: winners.length + 1, user_id: row.user_id, wallet_address: wallet, weighted_volume: Number(row.weighted_volume) });
  }
  return { winners, skipped };
}

/** Why a payout of this size cannot be saved, or null when it can. */
export function payoutProblem(totalLamports: bigint, shares: bigint[], eligible: number): string | null {
  if (eligible === 0) return "No trader on the leaderboard can be paid yet. Winners need verified trades and a wallet linked to their account.";
  if (shares.length === 0) return `That amount is too small to share: a winner must receive at least ${lamportsToSol(MIN_SHARE_LAMPORTS)} SOL.`;
  return shares.reduce((a, b) => a + b, 0n) === totalLamports ? null : "The shares do not add up to the payout.";
}

/** Real payouts must leave from the reward pool wallet; a Devnet rehearsal may use any admin wallet. */
export function payerProblem(network: PayoutNetwork, payer: string, poolWallet: string): string | null {
  if (network === "devnet" || payer === poolWallet) return null;
  return `Real payouts are sent from the reward pool wallet (${poolWallet.slice(0, 4)}…${poolWallet.slice(-4)}). Connect that wallet to approve this payout.`;
}

export interface PayoutItem { wallet_address: string; lamports: number | string | bigint }

/**
 * Checks a confirmed transaction against the approved payout: it must have
 * succeeded and every winner's balance must have grown by at least their share.
 * Returns the wallets that were short; empty means the payout is complete.
 */
// deno-lint-ignore no-explicit-any
export function unpaidWallets(tx: any, items: PayoutItem[]): string[] {
  const all = items.map((i) => i.wallet_address);
  if (!tx || tx.meta?.err) return all;
  // deno-lint-ignore no-explicit-any
  const keys: string[] = (tx.transaction?.message?.accountKeys ?? []).map((k: any) => (typeof k === "string" ? k : k?.pubkey));
  const pre: number[] = tx.meta?.preBalances ?? [];
  const post: number[] = tx.meta?.postBalances ?? [];
  return items
    .filter((item) => {
      const at = keys.indexOf(item.wallet_address);
      if (at < 0 || pre[at] == null || post[at] == null) return true;
      return BigInt(post[at]) - BigInt(pre[at]) < BigInt(item.lamports);
    })
    .map((i) => i.wallet_address);
}

/** How long a sent payment may stay unseen before it has certainly expired unsent. */
export const SUBMISSION_EXPIRY_MS = 5 * 60 * 1000;
