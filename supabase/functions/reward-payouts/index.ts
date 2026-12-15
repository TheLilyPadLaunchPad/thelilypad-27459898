/**
 * reward-payouts — SOL payouts to the trading leaderboard's top ten wallets, shared by trading volume.
 *
 * Nothing is paid automatically. An admin saves a payout round (the winners and
 * amounts are computed here, never taken from the browser), then approves it by
 * signing ONE transfer from their own wallet. This function relays that signed
 * transaction on the round's network, checks on chain that every winner received
 * their share, and only then marks the round paid. No server key moves funds.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { findTransaction, pickSolanaRpc, RpcUnavailableError, solanaRpcCall, solanaRpcEndpoints } from "../_shared/solanaRpc.ts";
import { base64ToBytes, readSignedTransaction } from "../_shared/signedTransaction.ts";
import { RelayError, relaySignedTransaction } from "../_shared/relayTransaction.ts";
import {
  DEFAULT_REWARD_POOL_WALLET, lamportsToSol, payerProblem, payoutProblem, pickWinners, planPayout, REWARD_PERIOD_DAYS,
  solToLamports, SUBMISSION_EXPIRY_MS, unpaidWallets, type PayoutNetwork,
} from "../_shared/rewardPayout.ts";

const ADDRESS = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const NETWORK = z.enum(["mainnet", "devnet"]);
const AMOUNT = z.string().max(20);
const RequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("preview"), network: NETWORK, totalSol: AMOUNT }),
  z.object({ action: z.literal("propose"), network: NETWORK, totalSol: AMOUNT }),
  z.object({ action: z.literal("prepare"), batchId: z.string().uuid(), payer: ADDRESS }),
  z.object({ action: z.literal("submit"), batchId: z.string().uuid(), transaction: z.string().min(100).max(1644).regex(/^[A-Za-z0-9+/]+={0,2}$/) }),
  z.object({ action: z.literal("check"), batchId: z.string().uuid() }),
  z.object({ action: z.literal("cancel"), batchId: z.string().uuid() }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (error: string, status = 400) => json({ ok: false, error }, status);

const poolWallet = () => Deno.env.get("REWARD_POOL_ADDRESS") || DEFAULT_REWARD_POOL_WALLET;
const endpoints = (network: PayoutNetwork) => solanaRpcEndpoints(network, Deno.env.get("HELIUS_API_KEY"));
const OUTAGE = "The Solana network is not answering right now. Nothing was changed — try again in a moment.";
const SELF_APPROVAL = "This payout includes your own account, so another admin has to approve it.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return fail("Sign in as an admin", 401);
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return fail("Sign in as an admin", 401);
    const { data: isAdmin } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (isAdmin !== true) return fail("Only admins can manage reward payouts", 403);

    const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ ok: false, error: "Invalid request", fields: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;

    const loadBatch = async (id: string) => {
      const { data: batch } = await admin.from("reward_payout_batches").select("*").eq("id", id).maybeSingle();
      if (!batch) return null;
      const { data: items } = await admin.from("reward_payout_items").select("rank, user_id, wallet_address, lamports, weighted_volume").eq("batch_id", id).order("rank");
      return { batch, items: items ?? [] };
    };
    const backToPending = (id: string) =>
      admin.from("reward_payout_batches")
        .update({ status: "pending", tx_signature: null, payer_wallet: null, approved_by: null, submitted_at: null })
        .eq("id", id).eq("status", "submitted");

    /** Reads a sent payment from chain and marks the round paid when every winner got their share. */
    // deno-lint-ignore no-explicit-any
    const settle = async (batch: any, items: any[]) => {
      const tx = await findTransaction(endpoints(batch.network), batch.tx_signature);
      if (!tx) return json({ ok: true, status: "submitted", confirmed: false });
      const short = unpaidWallets(tx, items);
      if (short.length > 0) {
        await admin.from("reward_payout_batches").update({ status: "cancelled" }).eq("id", batch.id).eq("status", "submitted");
        return fail("That payment did not send every winner their full share, so the round was not marked paid and has been closed. Check the transaction before saving a new round.", 409);
      }
      const { error } = await admin.rpc("settle_reward_payout_batch", { p_batch_id: batch.id });
      if (error) throw error;
      return json({ ok: true, status: "paid", confirmed: true, signature: batch.tx_signature });
    };

    if (body.action === "list") {
      const { data: pool } = await admin.from("buyback_pool").select("pool_balance").order("updated_at").limit(1).maybeSingle();
      const { data: batches, error } = await admin
        .from("reward_payout_batches")
        .select("id, network, status, total_lamports, period_start, period_end, payer_wallet, tx_signature, created_at, paid_at, reward_payout_items(rank, user_id, wallet_address, lamports, weighted_volume)")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return json({ ok: true, poolSol: String(pool?.pool_balance ?? 0), poolWallet: poolWallet(), batches: batches ?? [] });
    }

    if (body.action === "preview" || body.action === "propose") {
      const total = solToLamports(body.totalSol);
      if (!total) return fail("Enter the payout as a SOL amount, for example 1.5");
      const periodEnd = new Date();
      const periodStart = new Date(periodEnd.getTime() - REWARD_PERIOD_DAYS * 86_400_000);
      const { data: rows, error } = await admin.rpc("reward_leaderboard", { p_since: periodStart.toISOString(), p_limit: 40 });
      if (error) throw error;
      const { winners, skipped } = pickWinners(rows ?? [], user.id);
      const { paid: plan, tooSmall } = planPayout(total, winners);
      for (const w of tooSmall) skipped.push({ user_id: w.user_id, reason: "share_too_small" });
      const problem = payoutProblem(total, plan.map((w) => BigInt(w.lamports)), winners.length);
      if (body.action === "preview") {
        return json({ ok: true, network: body.network, totalLamports: total.toString(), winners: plan, skipped, problem });
      }
      if (problem) return fail(problem);
      const { data: batchId, error: saveError } = await admin.rpc("create_reward_payout_batch", {
        p_network: body.network,
        p_period_start: periodStart.toISOString(),
        p_period_end: periodEnd.toISOString(),
        p_created_by: user.id,
        p_items: plan,
      });
      if (saveError) {
        if (/reward_pool_exceeded/.test(saveError.message)) {
          return fail("That is more SOL than the reward pool holds once rounds already waiting are counted. Lower the amount or cancel a waiting round.");
        }
        throw saveError;
      }
      return json({ ok: true, batchId });
    }

    const loaded = await loadBatch(body.batchId);
    if (!loaded) return fail("Payout round not found", 404);
    const { batch, items } = loaded;
    const network = batch.network as PayoutNetwork;

    if (body.action === "cancel") {
      const { data: done } = await admin.from("reward_payout_batches").update({ status: "cancelled" })
        .eq("id", batch.id).eq("status", "pending").select("id");
      if (!done?.length) return fail("Only a round that is still waiting for approval can be cancelled.", 409);
      return json({ ok: true, status: "cancelled" });
    }

    // Approving a payment to yourself is never allowed, even for an admin.
    if (items.some((i) => i.user_id === user.id)) return fail(SELF_APPROVAL, 403);

    if (body.action === "prepare") {
      if (batch.status !== "pending") return fail("This round is not waiting for approval.", 409);
      const wrongPayer = payerProblem(network, body.payer, poolWallet());
      if (wrongPayer) return fail(wrongPayer, 403);
      const rpc = await pickSolanaRpc(endpoints(network));
      const [{ body: balance }, { body: latest }] = await Promise.all([
        solanaRpcCall([rpc], "getBalance", [body.payer, { commitment: "confirmed" }]),
        solanaRpcCall([rpc], "getLatestBlockhash", [{ commitment: "confirmed" }]),
      ]);
      const have = balance?.result?.value;
      if (typeof have !== "number" || !latest?.result?.value?.blockhash) throw new RpcUnavailableError();
      const need = BigInt(batch.total_lamports) + 100_000n;
      if (BigInt(have) < need) {
        return fail(`The paying wallet holds ${lamportsToSol(have)} SOL on ${network === "devnet" ? "Devnet" : "Mainnet"} but this payout needs about ${lamportsToSol(need)} SOL. Nothing was sent.`);
      }
      return json({
        ok: true, network,
        blockhash: latest.result.value.blockhash,
        lastValidBlockHeight: latest.result.value.lastValidBlockHeight,
        memo: `TheLilyPad:v1:reward:payout:batch=${batch.id}`,
        transfers: items.map((i) => ({ address: i.wallet_address, lamports: String(i.lamports) })),
      });
    }

    if (body.action === "submit") {
      let summary;
      try { summary = readSignedTransaction(base64ToBytes(body.transaction)); } catch { return fail("That is not a signed payout transaction."); }
      const wrongPayer = payerProblem(network, summary.feePayer, poolWallet());
      if (wrongPayer) return fail(wrongPayer, 403);
      if (items.some((i) => !summary.accounts.includes(i.wallet_address))) return fail("That transaction does not pay every winner in this round.");

      if (batch.status === "pending") {
        // Record the payment id before anything is broadcast, so one round can never be paid twice.
        const { data: claimed } = await admin.from("reward_payout_batches")
          .update({ status: "submitted", tx_signature: summary.signature, payer_wallet: summary.feePayer, approved_by: user.id, submitted_at: new Date().toISOString() })
          .eq("id", batch.id).eq("status", "pending").select("id");
        if (!claimed?.length) return fail("Another approval for this round is already in progress.", 409);
      } else if (batch.status !== "submitted" || batch.tx_signature !== summary.signature) {
        return fail("This round is not waiting for approval.", 409);
      }

      const rpc = await pickSolanaRpc(endpoints(network)).catch(() => null);
      if (!rpc) return json({ ok: true, status: "submitted", confirmed: false });
      try {
        const { confirmed } = await relaySignedTransaction(rpc, body.transaction, summary.signature);
        if (!confirmed) return json({ ok: true, status: "submitted", confirmed: false });
      } catch (e) {
        if (e instanceof RelayError && e.status === 400) {
          // The network refused it or it failed as a whole: no SOL moved, so it can be approved again.
          await backToPending(batch.id);
          return fail(e.message);
        }
        return json({ ok: true, status: "submitted", confirmed: false });
      }
      return await settle({ ...batch, tx_signature: summary.signature }, items);
    }

    // check: a payment that was sent but not seen confirming.
    if (batch.status !== "submitted" || !batch.tx_signature) return json({ ok: true, status: batch.status, confirmed: batch.status === "paid" });
    const { body: statuses } = await solanaRpcCall(endpoints(network), "getSignatureStatuses", [[batch.tx_signature], { searchTransactionHistory: true }]);
    if (statuses?.error || !statuses?.result) throw new RpcUnavailableError();
    const status = statuses.result.value?.[0];
    if (status?.err) {
      await backToPending(batch.id);
      return json({ ok: true, status: "pending", confirmed: false, message: "That payment failed on the network and no SOL moved. You can approve the round again." });
    }
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return await settle(batch, items);
    if (!status && Date.now() - new Date(batch.submitted_at).getTime() > SUBMISSION_EXPIRY_MS) {
      await backToPending(batch.id);
      return json({ ok: true, status: "pending", confirmed: false, message: "That payment expired before it was sent and no SOL moved. You can approve the round again." });
    }
    return json({ ok: true, status: "submitted", confirmed: false });
  } catch (e) {
    if (e instanceof RpcUnavailableError || (e instanceof RelayError && e.status >= 500)) return fail(OUTAGE, 503);
    console.error("reward-payouts error", (e as Error)?.message);
    return fail("Something went wrong with the payout service. Nothing was sent.", 500);
  }
});
