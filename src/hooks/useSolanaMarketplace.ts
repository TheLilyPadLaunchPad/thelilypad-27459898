import { useCallback } from "react";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { publicKey } from "@metaplex-foundation/umi";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import { addPlugin, approvePluginAuthorityV1, PluginType } from "@metaplex-foundation/mpl-core";
import bs58 from "bs58";
import { supabase } from "@/integrations/supabase/client";
import { useWallet } from "@/providers/WalletProvider";
import { initializeUmi } from "@/config/solana";
import { createMemoInstruction } from "@/lib/solanaProtocol";
import { listingNetworkForWallet, networkMismatch } from "@/lib/marketplaceNetwork";

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("marketplace-purchase", { body });
  if (error) {
    let msg = error.message;
    try { const ctx = await (error as any).context?.json?.(); if (ctx?.error) msg = ctx.error; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (!data?.ok) throw new Error(data?.error || "Request failed");
  return data;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/**
 * Hands a signed transaction to the marketplace service, which sends it on the
 * right network and waits for it. Re-sending the same signed transaction is safe.
 */
async function submitSigned(body: Record<string, unknown>): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await call(body);
    if (res.confirmed) return res.signature as string;
  }
  throw Object.assign(new Error("The network is still confirming this. Wait a moment and try again."), { pending: true });
}

/** Solana secondary marketplace: seller approval + buyer pay & receive. */
export function useSolanaMarketplace() {
  const { network, getSolanaProvider } = useWallet();

  /** Seller approves the marketplace key to move this NFT once it is bought. */
  const approveListing = useCallback(async (assetAddress: string) => {
    const provider = getSolanaProvider();
    if (!provider?.publicKey) throw new Error("Connect your Solana wallet");
    const target = listingNetworkForWallet(network);
    const prep = await call({ action: "prepare-approval", network: target, asset: assetAddress, seller: provider.publicKey.toBase58() });
    const umi = initializeUmi(network).use(walletAdapterIdentity({
      publicKey: provider.publicKey,
      signTransaction: provider.signTransaction.bind(provider),
      signAllTransactions: provider.signAllTransactions.bind(provider),
    } as any));
    const asset = publicKey(assetAddress);
    const collection = prep.collection ? publicKey(prep.collection) : undefined;
    const delegateKey = publicKey(prep.delegate);
    const builder = prep.hasTransferDelegate
      ? approvePluginAuthorityV1(umi, { asset, collection, pluginType: PluginType.TransferDelegate, newAuthority: { __kind: "Address", address: delegateKey } })
      : addPlugin(umi, { asset, collection, plugin: { type: "TransferDelegate", authority: { type: "Address", address: delegateKey } } } as any);
    // Built from the service's blockhash and sent by the service: no browser RPC.
    const signed = await builder
      .setBlockhash({ blockhash: prep.blockhash, lastValidBlockHeight: prep.lastValidBlockHeight })
      .buildAndSign(umi);
    return submitSigned({ action: "submit-approval", network: target, transaction: toBase64(umi.transactions.serialize(signed)) });
  }, [getSolanaProvider, network]);

  /** Buyer pays seller/royalty/fee in one tx, then the NFT is sent to their wallet. */
  const buyListing = useCallback(async (listingId: string, onStage?: (s: string) => void) => {
    const provider = getSolanaProvider();
    if (!provider?.publicKey) throw new Error("Connect your Solana wallet");
    const buyer = provider.publicKey.toBase58();
    onStage?.("Checking listing…");
    const quote = await call({ action: "quote", listingId, buyer });
    // Never send a payment on a different network than the listing lives on.
    const mismatch = networkMismatch(quote.network, network);
    if (mismatch) throw new Error(mismatch);

    const tx = new Transaction();
    for (const r of quote.recipients) {
      tx.add(SystemProgram.transfer({ fromPubkey: provider.publicKey, toPubkey: new PublicKey(r.address), lamports: BigInt(r.lamports) }));
    }
    tx.add(createMemoInstruction(quote.memo));
    tx.recentBlockhash = quote.blockhash;
    tx.lastValidBlockHeight = quote.lastValidBlockHeight;
    tx.feePayer = provider.publicKey;
    onStage?.("Approve payment in your wallet…");
    const signed = await provider.signTransaction(tx);
    if (!signed.signature) throw new Error("Your wallet did not sign the payment");
    const signature = bs58.encode(signed.signature);
    onStage?.("Sending payment…");
    try {
      await submitSigned({ action: "submit-payment", listingId, transaction: toBase64(signed.serialize()) });
    } catch (e) {
      // Sent but not yet confirmed: keep the payment id so delivery can be retried.
      if ((e as any)?.pending) throw Object.assign(e as Error, { paymentSignature: signature });
      throw e;
    }

    onStage?.("Payment confirmed — sending NFT to your wallet…");
    const settle = (attempt = 0): Promise<any> =>
      call({ action: "settle", listingId, buyer, signature }).catch(async (e) => {
        if (attempt < 2) { await new Promise((r) => setTimeout(r, 2500)); return settle(attempt + 1); }
        throw Object.assign(e, { paymentSignature: signature });
      });
    const done = await settle();
    return { signature, deliveryTx: done.deliveryTx, quote };
  }, [getSolanaProvider, network]);

  const retryDelivery = useCallback(async (listingId: string, signature: string) => {
    const provider = getSolanaProvider();
    if (!provider?.publicKey) throw new Error("Connect your Solana wallet");
    return call({ action: "settle", listingId, buyer: provider.publicKey.toBase58(), signature });
  }, [getSolanaProvider]);

  const getQuote = useCallback(async (listingId: string) => {
    const provider = getSolanaProvider();
    if (!provider?.publicKey) throw new Error("Connect your Solana wallet");
    const quote = await call({ action: "quote", listingId, buyer: provider.publicKey.toBase58() });
    const mismatch = networkMismatch(quote.network, network);
    if (mismatch) throw new Error(mismatch);
    return quote;
  }, [getSolanaProvider, network]);

  return { approveListing, buyListing, retryDelivery, getQuote };
}
