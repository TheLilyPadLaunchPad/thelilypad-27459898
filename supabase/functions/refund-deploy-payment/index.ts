/**
 * refund-deploy-payment
 *
 * Refunds a previously-collected launchpad deploy fee when the on-chain
 * deploy failed AFTER the creator's pre-payment was verified. Idempotent
 * via the `deploy_refunds` table — calling twice with the same signature
 * returns the original refund signature.
 *
 * Verification:
 *   1. The payment tx must exist on the correct network and match the
 *      protocol memo `TheLilyPad:v1:launchpad:deploy_collection`.
 *   2. The transfer must be FROM the requesting creator TO the platform
 *      treasury (derived from the configured TREASURY_PRIVATE_KEY /
 *      DEVNET_TREASURY_PRIVATE_KEY).
 *   3. No prior refund for the same payment signature.
 */
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  SystemProgram,
  TransactionInstruction,
} from "npm:@solana/web3.js@1.95.3";
import { sendWeb3AndConfirm, TransactionExpiredError, TransactionFailedError } from "../_shared/confirmSignature.ts";
import bs58 from "npm:bs58@6.0.0";
import {
  findTransaction,
  pickSolanaRpc,
  RpcUnavailableError,
  solanaRpcEndpoints,
  solanaRpcHeaders,
} from "../_shared/solanaRpc.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };
const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

function ok(body: unknown) {
  return new Response(JSON.stringify({ ok: true, ...(body as object) }), {
    status: 200,
    headers: jsonHeaders,
  });
}
function fail(phase: string, error: unknown, status = 500) {
  const message = (error as any)?.message || String(error);
  console.error(JSON.stringify({ level: "error", fn: "refund-deploy-payment", phase, error: message }));
  return new Response(JSON.stringify({ ok: false, phase, error: message }), {
    status,
    headers: jsonHeaders,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  let phase = "init";
  try {
    phase = "auth";
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return fail(phase, new Error("Missing Authorization header"), 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return fail(phase, new Error("Invalid token"), 401);

    phase = "payload";
    const { paymentSignature, network: rawNetwork, collectionId, reason } = await req.json();
    if (!paymentSignature || typeof paymentSignature !== "string") {
      return fail(phase, new Error("paymentSignature is required"), 400);
    }
    const network: "devnet" | "mainnet" = rawNetwork === "mainnet" ? "mainnet" : "devnet";

    phase = "service-role";
    const service = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Idempotency check
    phase = "idempotency";
    const { data: existing } = await service
      .from("deploy_refunds")
      .select("refund_signature, lamports, creator_address")
      .eq("payment_signature", paymentSignature)
      .maybeSingle();
    if (existing) {
      if (existing.refund_signature === "pending") {
        return fail(phase, new Error("A refund for this payment is already in progress"), 409);
      }
      // Only the creator who paid (verified below via wallet ownership) or an
      // admin may see refund details; otherwise respond generically.
      const { data: isAdmin } = await service.rpc("has_role", { _user_id: user.id, _role: "admin" });
      // Only the wallet saved on the caller's profile counts: it can only be set by the
      // signature-verified link step. Typed-in linked wallets are never proof.
      const { data: prof } = await service.from("user_profiles").select("wallet_address").eq("user_id", user.id).maybeSingle();
      const wallets = new Set([prof?.wallet_address].filter(Boolean));
      if (!isAdmin && !wallets.has(existing.creator_address)) {
        return fail(phase, new Error("Not authorized"), 403);
      }
      return ok({
        alreadyRefunded: true,
        refundSignature: existing.refund_signature,
        lamports: String(existing.lamports),
        creatorAddress: existing.creator_address,
      });
    }

    // Treasury / network
    phase = "treasury";
    const devKey = Deno.env.get("DEVNET_TREASURY_PRIVATE_KEY");
    const mainKey = Deno.env.get("TREASURY_PRIVATE_KEY");
    const treasuryKey = network === "mainnet" ? mainKey : devKey;
    if (!treasuryKey) {
      return fail(phase, new Error(`Treasury key not configured for ${network}`), 503);
    }
    const treasuryKeypair = Keypair.fromSecretKey(bs58.decode(treasuryKey));

    const heliusKey = Deno.env.get("HELIUS_API_KEY");
    // One endpoint serves the lookup and the refund transfer, with the
    // provider's required headers on both.
    phase = "verify-payment";
    let rpcUrl: string;
    // deno-lint-ignore no-explicit-any
    let tx: any;
    try {
      rpcUrl = await pickSolanaRpc(solanaRpcEndpoints(network, heliusKey));
      tx = await findTransaction([rpcUrl], paymentSignature);
    } catch (e) {
      if (!(e instanceof RpcUnavailableError)) throw e;
      return fail(
        phase,
        new Error("Could not reach Solana to look up this payment. Nothing was refunded yet — try again in a moment."),
        503,
      );
    }
    const connection = new Connection(rpcUrl, { commitment: "confirmed", httpHeaders: solanaRpcHeaders(rpcUrl) });

    if (!tx) return fail(phase, new Error("Payment tx not found on the requested network"), 404);
    if (tx.meta?.err) return fail(phase, new Error("Payment tx failed on-chain"), 400);

    const ixs: any[] = tx.transaction?.message?.instructions || [];
    const transfer = ixs.find((i) => i.program === "system" && i.parsed?.type === "transfer");
    if (!transfer) return fail(phase, new Error("No SOL transfer in payment tx"), 400);
    const info = transfer.parsed.info;
    const memoIx = ixs.find(
      (i) => i.programId === MEMO_PROGRAM_ID.toBase58() || i.program === "spl-memo",
    );
    const memo = memoIx?.parsed || memoIx?.data || "";
    if (!String(memo).includes("TheLilyPad:v1:launchpad:deploy_collection")) {
      return fail(phase, new Error("Payment tx is not a launchpad deploy fee"), 400);
    }
    if (String(info.destination) !== treasuryKeypair.publicKey.toBase58()) {
      return fail(phase, new Error("Payment was not sent to the platform treasury"), 400);
    }

    // Authorise refund: the caller must be the original payer (matched via
    // their wallet linked profile) OR a service-side admin job.
    phase = "authorize";
    const creatorAddress = String(info.source);
    const { data: profile } = await service
      .from("user_profiles")
      .select("user_id, wallet_address")
      .eq("user_id", user.id)
      .maybeSingle();
    const isOwner = profile?.wallet_address === creatorAddress;
    // also accept admin
    const { data: adminRole } = await service
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!isOwner && !adminRole) {
      return fail(phase, new Error("Only the original payer or an admin can request a refund"), 403);
    }

    const lamports = Number(info.lamports);
    if (!Number.isFinite(lamports) || lamports <= 0) {
      return fail(phase, new Error("Invalid payment lamports"), 400);
    }

    // Reserve the refund first, then check the deploy ledger. The deploy does the
    // mirror image (claims, then checks refunds), so a payment can never both
    // fund a deploy and be refunded.
    phase = "reserve";
    const { error: reserveError } = await service.from("deploy_refunds").insert({
      payment_signature: paymentSignature,
      collection_id: collectionId || null,
      creator_address: creatorAddress,
      lamports,
      refund_signature: "pending",
      reason: (reason || "").slice(0, 500),
      network,
    });
    if (reserveError) return fail(phase, new Error("A refund for this payment already exists"), 409);
    const releaseReservation = () => service.from("deploy_refunds").delete()
      .eq("payment_signature", paymentSignature).eq("refund_signature", "pending");
    const { data: usedPayment } = await service.from("deploy_payments")
      .select("status").eq("payment_signature", paymentSignature).maybeSingle();
    // A payment a deploy has spent is never refundable; one still held by an
    // unfinished deploy needs an admin to confirm nothing was launched.
    if (usedPayment && (usedPayment.status === "consumed" || !adminRole)) {
      await releaseReservation();
      return fail(phase, new Error("This payment was used for a deploy and cannot be refunded"), 409);
    }

    // Send refund
    phase = "send-refund";
    const recipient = new PublicKey(creatorAddress);

    const refundTx = new Transaction();
    refundTx.add(
      SystemProgram.transfer({
        fromPubkey: treasuryKeypair.publicKey,
        toPubkey: recipient,
        lamports,
      }),
    );
    const memoText = `TheLilyPad:v1:launchpad:refund_deploy:ref=${paymentSignature.slice(0, 20)}`;
    refundTx.add(
      new TransactionInstruction({
        keys: [],
        programId: MEMO_PROGRAM_ID,
        data: new TextEncoder().encode(memoText),
      }),
    );

    let refundSignature: string;
    try {
      refundSignature = await sendWeb3AndConfirm(connection, refundTx, [treasuryKeypair], rpcUrl);
    } catch (sendError) {
      // Released only when the transfer was rejected before reaching the network;
      // an uncertain outcome keeps the reservation so it cannot be paid twice.
      if (
        sendError instanceof TransactionFailedError || sendError instanceof TransactionExpiredError ||
        /simulation failed|insufficient/i.test((sendError as Error)?.message || "")
      ) await releaseReservation();
      throw sendError;
    }

    // Persist refund record
    phase = "persist";
    await service.from("deploy_refunds").update({ refund_signature: refundSignature })
      .eq("payment_signature", paymentSignature);

    console.log(`[refund] paid ${lamports} lamports to ${creatorAddress} sig=${refundSignature}`);
    return ok({
      refundSignature,
      lamports: String(lamports),
      creatorAddress,
    });
  } catch (error) {
    return fail(phase, error, 500);
  }
});
