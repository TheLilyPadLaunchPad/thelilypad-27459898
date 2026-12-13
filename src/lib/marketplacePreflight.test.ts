import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blockedPayout, blockedPayoutMessage, isFrozenAsset, RENT_EXEMPT_MIN_LAMPORTS } from "../../supabase/functions/marketplace-purchase/preflight";

const seller = "Seller", creator = "Creator", treasury = "Treasury";
// 0.01 SOL sale: 2% fee, 5% royalty.
const payouts = [
  { role: "seller", address: seller, lamports: 9_300_000n },
  { role: "royalty", address: creator, lamports: 500_000n },
  { role: "platform", address: treasury, lamports: 200_000n },
];

describe("marketplace checks before a buyer pays", () => {
  it("allows a sale when every wallet ends above the network minimum", () => {
    assert.equal(blockedPayout(payouts, { [seller]: 5_000_000n, [creator]: 1_000_000n, [treasury]: 1_000_000n }), null);
  });

  it("stops a sale whose fee would land in an empty marketplace wallet", () => {
    const blocked = blockedPayout(payouts, { [seller]: 5_000_000n, [creator]: 1_000_000n, [treasury]: 0n });
    assert.equal(blocked?.role, "platform");
    assert.equal(blockedPayoutMessage(blocked!, "mainnet").status, 503);
    assert.match(blockedPayoutMessage(blocked!, "devnet").error, /Devnet SOL to Treasury/);
  });

  it("stops a sale whose royalty is too small for an empty creator wallet", () => {
    const blocked = blockedPayout(payouts, { [seller]: 5_000_000n, [treasury]: 1_000_000n });
    assert.equal(blocked?.role, "royalty");
    assert.match(blockedPayoutMessage(blocked!, "mainnet").error, /creator's share/);
  });

  it("counts two payouts to the same wallet together", () => {
    const half = RENT_EXEMPT_MIN_LAMPORTS / 2n + 1n;
    const both = [{ role: "seller", address: seller, lamports: half }, { role: "platform", address: seller, lamports: half }];
    assert.equal(blockedPayout(both, {}), null);
  });

  it("treats frozen and permanently frozen NFTs as locked", () => {
    assert.equal(isFrozenAsset({ freezeDelegate: { frozen: true } }), true);
    assert.equal(isFrozenAsset({ permanentFreezeDelegate: { frozen: true } }), true);
    assert.equal(isFrozenAsset({ freezeDelegate: { frozen: false } }), false);
    assert.equal(isFrozenAsset({}), false);
  });
});
