import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { base64ToBytes, readSignedTransaction } from "../../supabase/functions/marketplace-purchase/txAccounts";
import { rejectionMessage } from "../../supabase/functions/marketplace-purchase/relay";

const signedPayment = () => {
  const buyer = Keypair.generate();
  const seller = Keypair.generate();
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: buyer.publicKey, toPubkey: seller.publicKey, lamports: 1000 }));
  tx.recentBlockhash = bs58.encode(new Uint8Array(32).fill(7));
  tx.feePayer = buyer.publicKey;
  tx.sign(buyer);
  return { buyer, seller, tx };
};

describe("marketplace relay only accepts its own signed transactions", () => {
  it("reads the payment id, payer and the seller out of a signed payment", () => {
    const { buyer, seller, tx } = signedPayment();
    const summary = readSignedTransaction(base64ToBytes(Buffer.from(tx.serialize()).toString("base64")));
    assert.ok(tx.signature);
    assert.equal(summary.signature, bs58.encode(tx.signature));
    assert.equal(summary.feePayer, buyer.publicKey.toBase58());
    assert.ok(summary.accounts.includes(seller.publicKey.toBase58()));
    assert.ok(!summary.accounts.includes(Keypair.generate().publicKey.toBase58()));
  });

  it("refuses an unsigned transaction", () => {
    const { tx } = signedPayment();
    const bytes = new Uint8Array(tx.serialize());
    bytes.fill(0, 1, 65);
    assert.throws(() => readSignedTransaction(bytes), /Invalid transaction/);
  });

  it("refuses truncated or oversized data", () => {
    const { tx } = signedPayment();
    const bytes = new Uint8Array(tx.serialize());
    assert.throws(() => readSignedTransaction(bytes.subarray(0, 80)), /Invalid transaction/);
    assert.throws(() => readSignedTransaction(new Uint8Array(1233).fill(1)), /Invalid transaction/);
  });

  it("treats a repeat send as success and explains real rejections", () => {
    assert.equal(rejectionMessage("This transaction has already been processed"), "");
    assert.match(rejectionMessage("Transfer: insufficient lamports 5, need 10"), /enough SOL/);
    assert.match(rejectionMessage("Blockhash not found"), /try again/i);
  });
});
