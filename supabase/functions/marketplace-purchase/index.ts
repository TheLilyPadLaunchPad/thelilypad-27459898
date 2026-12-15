/**
 * marketplace-purchase — Solana secondary sales for Metaplex Core assets.
 *
 * Flow:
 *  1. Seller lists: signs an on-chain TransferDelegate approval naming the
 *     platform marketplace key (the NFT stays in the seller's wallet).
 *  2. Buyer asks for a "quote": we check the seller still owns the NFT and the
 *     approval is still in place, then return the exact payment split.
 *  3. Buyer pays seller / creator royalty / platform fee in ONE transaction
 *     signed by their own wallet (memo carries the listing id).
 *  4. "settle": we verify that payment on chain, lock the listing, and use the
 *     delegate approval to move the NFT straight into the buyer's wallet.
 *
 * A payment signature can only ever be redeemed once.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { createUmi } from "npm:@metaplex-foundation/umi-bundle-defaults@1.4.1";
import { keypairIdentity, publicKey } from "npm:@metaplex-foundation/umi@1.4.1";
import { mplCore, fetchAsset, transferV1 } from "npm:@metaplex-foundation/mpl-core@1.7.0";
import bs58 from "npm:bs58@6.0.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { base64ToBytes, readSignedTransaction } from "../_shared/signedTransaction.ts";
import { relaySignedTransaction } from "../_shared/relayTransaction.ts";
import { sendUmiAndConfirm } from "../_shared/confirmSignature.ts";
import { marketplaceRpcHeaders } from "./rpcHeaders.ts";
import { blockedPayout, blockedPayoutMessage, FROZEN_MESSAGE, isFrozenAsset } from "./preflight.ts";
import { assertNetworkAccess, deliveryFundingError, listingNetwork, solanaRpcUrl, soldStatus, type ListingNetwork } from "../_shared/marketplaceNetwork.ts";

const ADDRESS = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
// A signed transaction is at most 1232 bytes, i.e. 1644 base64 characters.
const SIGNED_TX = z.string().min(100).max(1644).regex(/^[A-Za-z0-9+/]+={0,2}$/);
const RequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("config") }),
  z.object({ action: z.literal("prepare-approval"), network: z.enum(["mainnet", "devnet"]), asset: ADDRESS, seller: ADDRESS }),
  z.object({ action: z.literal("submit-approval"), network: z.enum(["mainnet", "devnet"]), transaction: SIGNED_TX }),
  z.object({ action: z.literal("submit-payment"), listingId: z.string().uuid(), transaction: SIGNED_TX }),
  z.object({ action: z.literal("quote"), listingId: z.string().uuid(), buyer: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/) }),
  z.object({ action: z.literal("settle"), listingId: z.string().uuid(), buyer: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/), signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/) }),
]);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const LAMPORTS = 1_000_000_000n;
const PLATFORM_FEE_BPS = 200n; // 2% secondary platform fee
const MAX_ROYALTY_BPS = 1000n; // cap creator royalty at 10%
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,90}$/;

const rpcUrl = (network: ListingNetwork) => solanaRpcUrl(network, Deno.env.get("HELIUS_API_KEY"));

function makeUmi(network: ListingNetwork) {
  const raw = Deno.env.get("TREASURY_PRIVATE_KEY");
  if (!raw) throw new Error("Marketplace signer is not configured");
  const umi = createUmi(rpcUrl(network), { httpHeaders: marketplaceRpcHeaders(rpcUrl(network)) }).use(mplCore());
  const secret = raw.trim().startsWith("[") ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw.trim());
  umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(secret)));
  return umi;
}

function toLamports(sol: number | string): bigint {
  const [w, f = ""] = String(sol).split(".");
  return BigInt(w || "0") * LAMPORTS + BigInt((f + "000000000").slice(0, 9));
}
const toSol = (l: bigint) => Number(l) / 1e9;

async function loadQuote(admin: any, umi: any, listingId: string, buyer: string) {
  const { data: listing, error } = await admin
    .from("nft_listings")
    .select("*, nft:minted_nfts(id, asset_id, chain, collection:collections(id, contract_address, creator_address, royalty_percent, chain))")
    .eq("id", listingId)
    .maybeSingle();
  if (error || !listing) throw Object.assign(new Error("Listing not found"), { status: 404 });
  if (listing.status !== "active") throw Object.assign(new Error("This listing is no longer available"), { status: 409 });
  if (listing.expires_at && new Date(listing.expires_at) < new Date())
    throw Object.assign(new Error("This listing has expired"), { status: 409 });
  const chain = listing.nft?.collection?.chain || listing.nft?.chain || "solana";
  if (chain !== "solana") throw Object.assign(new Error("Only Solana listings are supported here"), { status: 400 });
  if (listing.seller_address === buyer) throw Object.assign(new Error("You can't buy your own listing"), { status: 400 });
  const assetId = listing.nft?.asset_id;
  if (!assetId) throw Object.assign(new Error("This NFT has no on-chain asset address"), { status: 400 });

  const asset: any = await fetchAsset(umi, publicKey(assetId));
  if (String(asset.owner) !== listing.seller_address)
    throw Object.assign(new Error("The seller no longer owns this NFT"), { status: 409 });
  if (isFrozenAsset(asset)) throw Object.assign(new Error(FROZEN_MESSAGE), { status: 409 });
  const delegate = asset.transferDelegate?.authority;
  const platform = String(umi.identity.publicKey);
  if (!delegate || delegate.type !== "Address" || String(delegate.address) !== platform)
    throw Object.assign(new Error("The seller hasn't approved this sale on chain"), { status: 409 });

  const price = toLamports(listing.price);
  const fee = (price * PLATFORM_FEE_BPS) / 10000n;
  const creator: string | null = listing.nft?.collection?.creator_address || null;
  let royaltyBps = BigInt(Math.round(Number(listing.nft?.collection?.royalty_percent ?? 0) * 100));
  if (royaltyBps > MAX_ROYALTY_BPS) royaltyBps = MAX_ROYALTY_BPS;
  if (!creator || !BASE58.test(creator) || creator === listing.seller_address) royaltyBps = 0n;
  const royalty = (price * royaltyBps) / 10000n;
  const sellerAmt = price - fee - royalty;
  const treasury = Deno.env.get("TREASURY_ADDRESS") || platform;

  const recipients = [
    { role: "seller", address: listing.seller_address, lamports: sellerAmt },
    ...(royalty > 0n && creator ? [{ role: "royalty", address: creator, lamports: royalty }] : []),
    { role: "platform", address: treasury, lamports: fee },
  ].filter((r) => r.lamports > 0n);

  const collectionAddr = asset.updateAuthority?.type === "Collection" ? String(asset.updateAuthority.address) : null;
  return { listing, assetId, collectionAddr, price, fee, royalty, sellerAmt, recipients };
}

async function verifyPayment(network: ListingNetwork, signature: string, buyer: string, listingId: string, recipients: any[]) {
  let tx: any = null;
  for (let i = 0; i < 6 && !tx; i++) {
    const res = await fetch(rpcUrl(network), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...marketplaceRpcHeaders(rpcUrl(network)) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }] }),
    });
    tx = (await res.json())?.result;
    if (!tx) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!tx) throw new Error("Payment transaction not found on chain");
  if (tx.meta?.err) throw new Error("Payment transaction failed on chain");
  const keys = tx.transaction.message.accountKeys as any[];
  const addrs = keys.map((k) => (typeof k === "string" ? k : k.pubkey));
  const signers = keys.filter((k) => typeof k !== "string" && k.signer).map((k) => k.pubkey);
  if (!signers.includes(buyer)) throw new Error("Payment was not signed by your wallet");
  const logs: string[] = tx.meta?.logMessages ?? [];
  if (!logs.some((l) => l.includes(listingId))) throw new Error("Payment is not tagged for this listing");

  const need = new Map<string, bigint>();
  for (const r of recipients) need.set(r.address, (need.get(r.address) ?? 0n) + r.lamports);
  for (const [addr, lamports] of need) {
    const i = addrs.indexOf(addr);
    if (i < 0) throw new Error("Payment is missing a required recipient");
    const delta = BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]);
    if (delta < lamports) throw new Error("Payment amount is lower than the listing price");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !serviceKey || !anonKey) return json({ ok: false, error: "Marketplace is not configured" }, 503);
    const admin = createClient(url, serviceKey);
    const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ ok: false, error: "Invalid request", fields: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;
    const action = body.action;

    if (body.action === "config") {
      const umi = makeUmi("mainnet");
      return json({ ok: true, delegate: String(umi.identity.publicKey), platformFeeBps: Number(PLATFORM_FEE_BPS) });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ ok: false, error: "Sign in to buy" }, 401);
    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ ok: false, error: "Sign in to buy" }, 401);

    const requireAdminForTest = async (network: ListingNetwork) => {
      if (network === "mainnet") return;
      const { data: isAdmin } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });
      assertNetworkAccess(network, isAdmin === true);
    };

    // Seller approval: the server reads the NFT and relays the signed approval,
    // so listing works the same on Mainnet as it does on Devnet.
    if (body.action === "prepare-approval" || body.action === "submit-approval") {
      const network = listingNetwork(body.network);
      await requireAdminForTest(network);
      const umi = makeUmi(network);
      const delegate = String(umi.identity.publicKey);
      if (body.action === "prepare-approval") {
        let asset: any;
        try { asset = await fetchAsset(umi, publicKey(body.asset)); }
        catch (e) {
          if ((e as any)?.name === "AccountNotFoundError") {
            return json({ ok: false, error: `This NFT wasn't found on Solana ${network === "devnet" ? "Devnet" : "Mainnet"}.` }, 404);
          }
          return json({ ok: false, error: "The Solana network is not answering. Try again." }, 502);
        }
        if (String(asset.owner) !== body.seller) return json({ ok: false, error: "This wallet doesn't own the NFT" }, 409);
        if (isFrozenAsset(asset)) return json({ ok: false, error: FROZEN_MESSAGE }, 409);
        const latest = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
        return json({
          ok: true, network, delegate,
          collection: asset.updateAuthority?.type === "Collection" ? String(asset.updateAuthority.address) : null,
          hasTransferDelegate: !!asset.transferDelegate,
          blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight,
        });
      }
      let summary;
      try { summary = readSignedTransaction(base64ToBytes(body.transaction)); }
      catch { return json({ ok: false, error: "Invalid transaction" }, 400); }
      // Only relay approvals that name the marketplace key.
      if (!summary.accounts.includes(delegate)) return json({ ok: false, error: "This is not a marketplace approval" }, 400);
      const { confirmed } = await relaySignedTransaction(rpcUrl(network), body.transaction, summary.signature);
      return json({ ok: true, signature: summary.signature, confirmed });
    }

    const listingId = String(body.listingId || "");
    const buyer = body.action === "submit-payment" ? "" : String(body.buyer || "");
    if (!/^[0-9a-f-]{36}$/i.test(listingId)) return json({ ok: false, error: "Invalid request" }, 400);
    if (body.action !== "submit-payment" && !BASE58.test(buyer)) return json({ ok: false, error: "Invalid request" }, 400);

    // The listing's own network decides where the sale is checked and delivered.
    const { data: row } = await admin.from("nft_listings").select("network, status, seller_address").eq("id", listingId).maybeSingle();
    if (!row) return json({ ok: false, error: "Listing not found" }, 404);
    const network = listingNetwork(row.network);
    await requireAdminForTest(network);

    // Buyer payment: relayed on the listing's own network, never one the browser picks.
    if (body.action === "submit-payment") {
      if (row.status !== "active") return json({ ok: false, error: "This listing is no longer available" }, 409);
      let summary;
      try { summary = readSignedTransaction(base64ToBytes(body.transaction)); }
      catch { return json({ ok: false, error: "Invalid transaction" }, 400); }
      // Only relay payments that pay this listing's seller.
      if (!summary.accounts.includes(row.seller_address)) return json({ ok: false, error: "This payment is not for this listing" }, 400);
      const { confirmed } = await relaySignedTransaction(rpcUrl(network), body.transaction, summary.signature);
      return json({ ok: true, signature: summary.signature, confirmed });
    }
    const umi = makeUmi(network);

    if (action === "quote") {
      const q = await loadQuote(admin, umi, listingId, buyer);
      // Stop before the buyer pays if the delivery wallet can't cover the hand-over fee.
      const balance = await umi.rpc.getBalance(umi.identity.publicKey);
      const unfunded = deliveryFundingError(network, balance.basisPoints, String(umi.identity.publicKey));
      if (unfunded) return json({ ok: false, error: unfunded }, 503);
      // The network refuses a payout that leaves a wallet below its minimum balance.
      const balances: Record<string, bigint> = {};
      for (const address of new Set(q.recipients.map((r) => r.address))) {
        balances[address] = (await umi.rpc.getBalance(publicKey(address))).basisPoints;
      }
      const blocked = blockedPayout(q.recipients, balances);
      if (blocked) {
        const { error, status } = blockedPayoutMessage(blocked, network);
        return json({ ok: false, error }, status);
      }
      const latest = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
      // Rehearse the hand-over before any money moves: a locked NFT or collection fails here, not after payment.
      const rehearsal = await transferV1(umi, {
        asset: publicKey(q.assetId),
        newOwner: publicKey(buyer),
        ...(q.collectionAddr ? { collection: publicKey(q.collectionAddr) } : {}),
      }).setBlockhash(latest).buildAndSign(umi);
      const simRes = await fetch(rpcUrl(network), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...marketplaceRpcHeaders(rpcUrl(network)) },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "simulateTransaction",
          params: [btoa(String.fromCharCode(...umi.transactions.serialize(rehearsal))), { encoding: "base64", commitment: "confirmed" }] }),
        signal: AbortSignal.timeout(10_000),
      }).then((r) => r.json()).catch(() => null);
      if (!simRes?.result) return json({ ok: false, error: "The Solana network is not answering. Try again." }, 502);
      if (simRes.result.value?.err) {
        console.error("delivery rehearsal failed", listingId, JSON.stringify(simRes.result.value.err), (simRes.result.value.logs ?? []).slice(-3).join(" | "));
        return json({ ok: false, error: "This NFT can't be handed over right now (it may be locked by its collection), so it can't be bought." }, 409);
      }
      return json({
        ok: true,
        network,
        blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight,
        memo: `TheLilyPad:v1:marketplace:buy:listing=${listingId}`,
        recipients: q.recipients.map((r) => ({ ...r, lamports: r.lamports.toString() })),
        price: toSol(q.price), platformFee: toSol(q.fee), royalty: toSol(q.royalty), sellerProceeds: toSol(q.sellerAmt),
      });
    }

    if (action === "settle") {
      const signature = String(body.action === "settle" ? body.signature : "");
      if (!BASE58.test(signature)) return json({ ok: false, error: "Invalid signature" }, 400);

      // Idempotent retry: already settled with this payment.
      const { data: prior } = await admin.from("nft_listings").select("id,status,delivery_tx,delivery_error,buyer_id,buyer_address").eq("payment_tx", signature).maybeSingle();
      if (prior) {
        if (prior.id !== listingId) return json({ ok: false, error: "Payment already used" }, 409);
        // Retries are bound to the buyer who originally paid.
        if (prior.buyer_id !== user.id || prior.buyer_address !== buyer) {
          return json({ ok: false, error: "Payment already used" }, 409);
        }
        if (prior.status === "sold" || prior.status === "test_sold") return json({ ok: true, deliveryTx: prior.delivery_tx });
        if (prior.status !== "delivery_failed") return json({ ok: false, error: "Purchase is still processing" }, 409);
      }

      let q;
      if (!prior) {
        q = await loadQuote(admin, umi, listingId, buyer);
        await verifyPayment(network, signature, buyer, listingId, q.recipients);
        const { data: locked } = await admin.from("nft_listings")
          .update({ status: "settling", payment_tx: signature, buyer_id: user.id, buyer_address: buyer,
            royalty_amount: toSol(q.royalty), platform_fee_amount: toSol(q.fee), seller_proceeds: toSol(q.sellerAmt) })
          .eq("id", listingId).eq("status", "active").select("id").maybeSingle();
        if (!locked) return json({ ok: false, error: "Someone else bought this first. Contact support for a refund.", refundNeeded: true }, 409);
      } else {
        // Retry of a failed delivery for an already-verified payment.
        const { data: l } = await admin.from("nft_listings").select("*, nft:minted_nfts(asset_id)").eq("id", listingId).single();
        const asset: any = await fetchAsset(umi, publicKey(l.nft.asset_id));
        q = { listing: l, assetId: l.nft.asset_id,
          collectionAddr: asset.updateAuthority?.type === "Collection" ? String(asset.updateAuthority.address) : null };
      }

      try {
        const res = await sendUmiAndConfirm(umi, transferV1(umi, {
          asset: publicKey(q.assetId),
          newOwner: publicKey(buyer),
          ...(q.collectionAddr ? { collection: publicKey(q.collectionAddr) } : {}),
        }), rpcUrl(network));
        const deliveryTx = res.signatureText;
        await admin.from("nft_listings").update({ status: soldStatus(network), sold_at: new Date().toISOString(), delivery_tx: deliveryTx, tx_hash: signature, delivery_error: null }).eq("id", listingId);
        await admin.from("minted_nfts").update({ owner_address: buyer, owner_id: user.id }).eq("id", q.listing.nft_id);
        return json({ ok: true, deliveryTx });
      } catch (e) {
        const msg = (e as any)?.message || String(e);
        console.error("delivery failed", listingId, msg);
        await admin.from("nft_listings").update({ status: "delivery_failed", delivery_error: msg.slice(0, 500) }).eq("id", listingId);
        return json({ ok: false, error: "Payment received but delivery failed. Tap retry.", retryable: true }, 502);
      }
    }

    return json({ ok: false, error: "Unknown action" }, 400);
  } catch (e) {
    const status = (e as any)?.status || 500;
    console.error("marketplace-purchase", (e as any)?.message);
    return json({ ok: false, error: status === 500 ? "Something went wrong" : (e as any).message }, status);
  }
});
