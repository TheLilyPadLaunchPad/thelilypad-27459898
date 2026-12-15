import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@solana/web3.js";
import {
  DEFAULT_REWARD_POOL_WALLET, payerProblem, payoutProblem, pickWinners, planPayout, solToLamports, splitPayout, unpaidWallets,
} from "../../supabase/functions/_shared/rewardPayout";

const W = ["7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", "5m1ANTPnTsfQCDp8TyDKJYx8BWiEzt1Gomshsc2V3HNe", "FuvA3GMUtCjDXJgFJPZnAAru2cmK3fG3dNjBhTXodsFH"];

describe("SOL reward payouts", () => {
  it("shares a payout by how much each winner traded", () => {
    assert.deepEqual(splitPayout(solToLamports("1")!, [60, 30, 10]), [600_000_000n, 300_000_000n, 100_000_000n]);
    assert.deepEqual(splitPayout(1_000_000_000n, [5, 5]), [500_000_000n, 500_000_000n]);
  });

  it("always pays out the exact total, even with rounding", () => {
    for (const [total, volumes] of [[1_000_000_001n, [3, 3, 3]], [999_999_999n, [7.5, 0.25]], [7n, [1, 1, 1]], [123_456_789n, [42]]] as const) {
      const shares = splitPayout(total, [...volumes]);
      assert.equal(shares.reduce((a, b) => a + b, 0n), total);
      assert.equal(shares.length, volumes.length);
    }
  });

  it("pays at most the top ten", () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ user_id: `u${i}`, weighted_volume: 100 - i, wallet_address: Keypair.generate().publicKey.toBase58() }));
    const { winners } = pickWinners(rows, "nobody");
    assert.equal(winners.length, 10);
    assert.deepEqual(winners.map((w) => w.user_id), rows.slice(0, 10).map((r) => r.user_id));
  });

  it("leaves out the lowest winners whose share is too small to send and shares it among the rest", () => {
    const winner = (rank: number, v: number) => ({ rank, user_id: `u${rank}`, wallet_address: W[rank - 1], weighted_volume: v });
    const { paid, tooSmall } = planPayout(10_000_000n, [winner(1, 60), winner(2, 39.99), winner(3, 0.01)]);
    assert.deepEqual(tooSmall.map((w) => w.user_id), ["u3"]);
    assert.equal(paid.reduce((a, w) => a + BigInt(w.lamports), 0n), 10_000_000n);
    assert.equal(planPayout(500_000n, [winner(1, 1)]).paid.length, 0);
  });

  it("reads typed SOL amounts exactly and refuses anything that is not a positive amount", () => {
    assert.equal(solToLamports("0.1"), 100_000_000n);
    assert.equal(solToLamports("2.000000001"), 2_000_000_001n);
    for (const bad of ["0", "-1", "1e3", "abc", "", "1.0000000001"]) assert.equal(solToLamports(bad), null);
  });

  it("pays only traders with a linked wallet and never the admin approving the payout", () => {
    const { winners, skipped } = pickWinners([
      { user_id: "admin", weighted_volume: 90, wallet_address: W[0] },
      { user_id: "a", weighted_volume: 80, wallet_address: null },
      { user_id: "b", weighted_volume: 70, wallet_address: W[1] },
      { user_id: "c", weighted_volume: 60, wallet_address: "0x54Ac7Bcaba9A41b701066B7D8b204Ec14b72C96E" },
      { user_id: "d", weighted_volume: 50, wallet_address: W[1] },
      { user_id: "e", weighted_volume: 40, wallet_address: W[2] },
      { user_id: "f", weighted_volume: 30, wallet_address: W[3] },
      { user_id: "g", weighted_volume: 20, wallet_address: W[0] },
    ], "admin");
    assert.deepEqual(winners.map((w) => [w.rank, w.user_id]), [[1, "b"], [2, "e"], [3, "f"], [4, "g"]]);
    assert.deepEqual(skipped.map((s) => s.reason), ["approving_admin", "no_linked_wallet", "no_linked_wallet", "duplicate_wallet"]);
  });

  it("refuses payouts with no eligible winner or an amount too small to send", () => {
    assert.match(payoutProblem(1_000_000_000n, [], 0)!, /No trader/);
    assert.match(payoutProblem(500_000n, [], 2)!, /too small/);
    assert.equal(payoutProblem(1_000_000_000n, splitPayout(1_000_000_000n, [2, 1]), 2), null);
  });

  it("requires the reward pool wallet for real payouts but not for Devnet rehearsals", () => {
    assert.equal(payerProblem("mainnet", DEFAULT_REWARD_POOL_WALLET, DEFAULT_REWARD_POOL_WALLET), null);
    assert.match(payerProblem("mainnet", W[0], DEFAULT_REWARD_POOL_WALLET)!, /reward pool wallet/);
    assert.equal(payerProblem("devnet", W[0], DEFAULT_REWARD_POOL_WALLET), null);
  });

  it("counts a payout as paid only when every winner received their full share", () => {
    const items = [{ wallet_address: W[1], lamports: 500 }, { wallet_address: W[2], lamports: 300 }];
    const tx = (post: number[], err: unknown = null) => ({
      meta: { err, preBalances: [10_000, 0, 100], postBalances: post },
      transaction: { message: { accountKeys: [{ pubkey: W[0] }, { pubkey: W[1] }, { pubkey: W[2] }] } },
    });
    assert.deepEqual(unpaidWallets(tx([9_000, 500, 400]), items), []);
    assert.deepEqual(unpaidWallets(tx([9_000, 500, 399]), items), [W[2]]);
    assert.deepEqual(unpaidWallets(tx([9_000, 500, 400], { InstructionError: [] }), items), [W[1], W[2]]);
    assert.deepEqual(unpaidWallets(null, items), [W[1], W[2]]);
    assert.deepEqual(unpaidWallets(tx([9_000, 500, 400]), [{ wallet_address: W[3], lamports: 1 }]), [W[3]]);
  });
});
