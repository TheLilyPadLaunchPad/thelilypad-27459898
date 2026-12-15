import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blockedPayout, blockedPayoutMessage, isFrozenAsset, RENT_EXEMPT_MIN_LAMPORTS } from "../../supabase/functions/marketplace-purchase/preflight";
import { marketplaceRpcHeaders } from "../../supabase/functions/marketplace-purchase/rpcHeaders";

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
    if (!blocked) throw new Error("Expected a blocked payout");
    assert.equal(blockedPayoutMessage(blocked, "mainnet").status, 503);
    assert.match(blockedPayoutMessage(blocked, "devnet").error, /Devnet SOL to Treasury/);
  });

  it("stops a sale whose royalty is too small for an empty creator wallet", () => {
    const blocked = blockedPayout(payouts, { [seller]: 5_000_000n, [treasury]: 1_000_000n });
    assert.equal(blocked?.role, "royalty");
    if (!blocked) throw new Error("Expected a blocked payout");
    assert.match(blockedPayoutMessage(blocked, "mainnet").error, /creator's share/);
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

describe("marketplace provider access", () => {
  it("sends the approved origin to Helius on both marketplace networks", () => {
    for (const network of ["mainnet", "devnet"]) {
      assert.deepEqual(marketplaceRpcHeaders(`https://${network}.helius-rpc.com/?api-key=test`), { Origin: "https://th3lilypad.com" });
    }
  });
  it("never adds a browser origin to public Solana nodes", () => {
    assert.deepEqual(marketplaceRpcHeaders("https://api.mainnet-beta.solana.com"), {});
    assert.deepEqual(marketplaceRpcHeaders("https://api.devnet.solana.com"), {});
  });
});
