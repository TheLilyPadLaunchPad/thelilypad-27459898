/**
 * deploy-metaplex-launchpad
 *
 * Canonical Metaplex Core + Candy Machine deployer.
 * Mirrors the fixed-cost flow from scripts/deploy-cm.ts:
 *
 *   1. createCollection (with plugins)
 *   2. createCandyMachine  (hiddenSettings preferred → 1 tx, no addConfigLines)
 *   3. createCandyGuard + wrap
 *
 * Uses `npm:` specifiers (not esm.sh) so the Deno edge runtime can build
 * a stable lockfile — esm.sh imports were the source of opaque 500 / blank
 * screen crashes on this function.
 *
 * Returns a structured `{ ok, phase, error, stack }` body on failure so the
 * client/runtime-error report actually contains a cause.
 */
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { checkDeployPayment, SOLANA_SIGNATURE } from "../_shared/deployPayment.ts";
import {
  ConfirmationPendingError, sendUmiAndConfirm, signatureOutcome, TransactionExpiredError, TransactionFailedError,
} from "../_shared/confirmSignature.ts";
import { createUmi } from "npm:@metaplex-foundation/umi-bundle-defaults@0.9.2";
import {
  keypairIdentity,
  createSignerFromKeypair,
  publicKey,
  some,
  sol,
  dateTime,
} from "npm:@metaplex-foundation/umi@0.9.2";
import {
  mplCore,
  createCollection,
  ruleSet,
} from "npm:@metaplex-foundation/mpl-core@1.1.1";
import {
  mplCandyMachine,
  createCandyMachine,
  createCandyGuard,
  wrap,
  findCandyGuardPda,
  addConfigLines,
} from "npm:@metaplex-foundation/mpl-core-candy-machine@0.3.0";
import {
  mplToolbox,
  setComputeUnitPrice,
  setComputeUnitLimit,
} from "npm:@metaplex-foundation/mpl-toolbox@0.9.4";
import bs58 from "npm:bs58@6.0.0";
import {
  findTransaction,
  pickSolanaRpc,
  RpcUnavailableError,
  solanaRpcCall,
  solanaRpcEndpoints,
  solanaRpcHeaders,
} from "../_shared/solanaRpc.ts";

// ─── CORS / response helpers ────────────────────────────────────────────────
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };
const ok = (body: unknown) =>
  new Response(JSON.stringify({ ok: true, ...(body as object) }), { status: 200, headers: jsonHeaders });
const fail = (phase: string, error: unknown, status = 500) => {
  const message = (error as any)?.message || String(error);
  const stack = (error as any)?.stack || undefined;
  console.error(JSON.stringify({ level: "error", phase, error: message, stack }));
  return new Response(
    JSON.stringify({ ok: false, phase, error: message }),
    { status, headers: jsonHeaders },
  );
};

// ─── Transaction simulation helper ──────────────────────────────────────────
// Runs a dry-run against the RPC BEFORE the user is committed to the on-chain
// state change. Lets us catch InvalidAuthority / insufficient-funds / program
// errors without burning fees and without leaving the caller in limbo.
// Returns { ok: true } on success, or { ok: false, error, logs } on failure.
async function simulateUmiBuilder(
  umi: any,
  builder: any,
  rpcUrl: string,
  label: string,
): Promise<{ ok: true } | { ok: false; error: string; logs: string[] }> {
  try {
    const tx = await builder.buildAndSign(umi);
    const serialized = umi.transactions.serialize(tx);
    const base64 = btoa(String.fromCharCode(...serialized));
    const { body: res } = await solanaRpcCall([rpcUrl], "simulateTransaction", [
      base64,
      {
        encoding: "base64",
        commitment: "processed",
        sigVerify: false,
        replaceRecentBlockhash: true,
      },
    ]);

    const value = res?.result?.value;
    const logs: string[] = Array.isArray(value?.logs) ? value.logs.slice(-50) : [];
    if (value?.err) {
      const errStr = typeof value.err === "string" ? value.err : JSON.stringify(value.err);
      console.error(`[simulate:${label}] FAILED err=${errStr}`);
      logs.forEach((l) => console.error(`[simulate:${label}] ${l}`));
      return { ok: false, error: `Simulation failed: ${errStr}`, logs };
    }
    if (res?.error) {
      console.error(`[simulate:${label}] RPC error ${JSON.stringify(res.error)}`);
      return { ok: false, error: `RPC error: ${res.error?.message || JSON.stringify(res.error)}`, logs };
    }
    const cu = value?.unitsConsumed;
    console.log(`[simulate:${label}] ok · CU=${cu ?? "?"} logs=${logs.length}`);
    return { ok: true };
  } catch (e: any) {
    const msg = e?.message || String(e);
    console.error(`[simulate:${label}] exception ${msg}`);
    return { ok: false, error: `Simulation exception: ${msg}`, logs: [] };
  }
}



// ─── Plugin builder ─────────────────────────────────────────────────────────
type PluginCfg = { enabled: boolean; config?: Record<string, any> } | undefined;
function buildCollectionPlugins(
  plugins: Record<string, PluginCfg> | undefined,
  fallback: { royaltyBps: number; creator: string },
): any[] {
  const out: any[] = [];
  const p = plugins || {};
  const isOn = (id: string) => p[id]?.enabled;
  const cfg = (id: string) => p[id]?.config || {};

  // Royalties — always include
  const c = cfg("Royalties");
  out.push({
    type: "Royalties",
    basisPoints: Number(c.basisPoints ?? fallback.royaltyBps),
    creators: (c.creators && c.creators.length > 0
      ? c.creators
      : [{ address: fallback.creator, percentage: 100 }]
    ).map((cr: any) => ({
      address: publicKey(cr.address),
      percentage: Number(cr.percentage ?? cr.share ?? 100),
    })),
    ruleSet: ruleSet(c.ruleSet || "None"),
  });

  if (isOn("Attributes")) out.push({ type: "Attributes", attributeList: cfg("Attributes").attributeList || [] });
  if (isOn("VerifiedCreators")) out.push({ type: "VerifiedCreators", signatures: cfg("VerifiedCreators").signatures || [] });
  if (isOn("PermanentFreezeDelegate")) out.push({ type: "PermanentFreezeDelegate", frozen: !!cfg("PermanentFreezeDelegate").frozen });
  if (isOn("PermanentTransferDelegate")) out.push({ type: "PermanentTransferDelegate" });
  if (isOn("PermanentBurnDelegate")) out.push({ type: "PermanentBurnDelegate" });
  if (isOn("ImmutableMetadata")) out.push({ type: "ImmutableMetadata" });
  if (isOn("AddBlocker")) out.push({ type: "AddBlocker" });
  if (isOn("UpdateDelegate")) {
    const c2 = cfg("UpdateDelegate");
    out.push({
      type: "UpdateDelegate",
      additionalDelegates: (c2.additionalDelegates || []).map((a: string) => publicKey(a)),
    });
  }
  if (isOn("Autograph")) out.push({ type: "Autograph", signatures: cfg("Autograph").signatures || [] });
  return out;
}

// ─── Guard builder ──────────────────────────────────────────────────────────
function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}
function buildSingleGuard(id: string, c: any): any | null {
  const num = (v: any, d = 0) => Number(v ?? d);
  switch (id) {
    case "botTax":
      return some({ lamports: sol(num(c.lamports, 0.01)), lastInstruction: c.lastInstruction !== false });
    case "solPayment":
      return some({ lamports: sol(num(c.amount)), destination: publicKey(c.destination) });
    case "tokenPayment":
    case "freezeTokenPayment":
      return some({
        amount: BigInt(Math.floor(num(c.amount) * Math.pow(10, num(c.decimals, 6)))),
        mint: publicKey(c.mint),
        destinationAta: publicKey(c.destinationAta),
      });
    case "freezeSolPayment":
      return some({ lamports: sol(num(c.amount)), destination: publicKey(c.destination) });
    case "startDate":
    case "endDate":
      return some({ date: dateTime(new Date(c.date)) });
    case "mintLimit":
      return some({ id: num(c.id, 1) % 256, limit: num(c.limit, 1) });
    case "redeemedAmount":
      return some({ maximum: BigInt(Math.max(0, num(c.maximum, 0))) });
    case "addressGate":
      return some({ address: publicKey(c.address) });
    case "allowList": {
      const bytes = hexToBytes(String(c.merkleRoot || ""));
      if (bytes.length !== 32) return null;
      return some({ merkleRoot: bytes });
    }
    case "nftGate":
    case "nftBurn":
    case "assetGate":
    case "assetBurn":
      return some({ requiredCollection: publicKey(c.requiredCollection) });
    case "nftPayment":
    case "assetPayment":
      return some({
        requiredCollection: publicKey(c.requiredCollection),
        destination: publicKey(c.destination),
      });
    case "tokenGate":
    case "tokenBurn":
      return some({ mint: publicKey(c.mint), amount: BigInt(Math.floor(num(c.amount))) });
    case "gatekeeper":
      return some({ gatekeeperNetwork: publicKey(c.gatekeeperNetwork), expireOnUse: !!c.expireOnUse });
    case "thirdPartySigner":
      return some({ signerKey: publicKey(c.signerKey) });
    default:
      return null;
  }
}
function buildGuardSet(set: Record<string, any> | undefined): Record<string, any> {
  const out: Record<string, any> = {};
  if (!set) return out;
  for (const [id, cfg] of Object.entries(set)) {
    if (!cfg || cfg.enabled === false) continue;
    try {
      const v = buildSingleGuard(id, cfg);
      if (v !== null) out[id] = v;
    } catch (e) {
      console.warn(`[guards] skipped ${id}: ${(e as Error).message}`);
    }
  }
  return out;
}

// ─── SHA-256 hash for hiddenSettings ────────────────────────────────────────
async function sha256Bytes(input: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return new Uint8Array(buf);
}

// ─── Handler ────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let phase = "init";
  let paymentVerified = false;
  // True once this request holds the payment in the server-only ledger.
  let paymentClaimed = false;
  // True once the treasury-signed deploy transaction has been broadcast.
  let onChainCreated = false;
  let paymentSignatureForRefund: string | undefined;
  let collectionIdForError: string | undefined;
  let supabaseServiceRoleOuter: any = null;
  try {
    // Auth
    phase = "auth";
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return fail(phase, new Error("Missing Authorization header"), 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return fail(phase, new Error("Invalid token"), 401);

    // Payload
    phase = "payload";
    const payload = await req.json();
    const network: "devnet" | "mainnet" = payload.network === "mainnet" ? "mainnet" : "devnet";

    // Preflight: client checks network is configured BEFORE asking the
    // creator to sign the deploy-fee transaction.
    if (payload.preflight === true) {
      const devKeyP = Deno.env.get("DEVNET_TREASURY_PRIVATE_KEY");
      const mainKeyP = Deno.env.get("TREASURY_PRIVATE_KEY");
      const keyAvailable = network === "mainnet" ? !!mainKeyP : !!devKeyP;
      // The wallet that pays the deploy rent is the one the fee must reach.
      // The app pays this address, so sender and verifier cannot disagree.
      let payTo: string | null = null;
      try {
        const preflightKey = network === "mainnet" ? mainKeyP : devKeyP;
        if (preflightKey) {
          payTo = String(
            createUmi("http://127.0.0.1").eddsa.createKeypairFromSecretKey(bs58.decode(preflightKey)).publicKey,
          );
        }
      } catch (_) {
        payTo = null;
      }
      // Make the same network read the deploy needs, so an unreachable
      // provider stops the creator before they pay.
      let rpcReachable = true;
      try {
        await pickSolanaRpc(solanaRpcEndpoints(network, Deno.env.get("HELIUS_API_KEY")));
      } catch (_) {
        rpcReachable = false;
      }
      // A fee this creator already paid for this collection whose launch never
      // finished is reused, even if their device forgot it.
      let pendingPayment: string | null = null;
      if (typeof payload.collectionId === "string" && /^[0-9a-f-]{36}$/i.test(payload.collectionId)) {
        const ledger = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const { data: held } = await ledger.from("deploy_payments")
          .select("payment_signature")
          .eq("collection_id", payload.collectionId).eq("user_id", user.id)
          .eq("network", network).eq("status", "claimed")
          .not("deploy_result", "is", null)
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        pendingPayment = held?.payment_signature ?? null;
      }
      return ok({
        preflight: true,
        network,
        keyAvailable: keyAvailable && !!payTo,
        payTo,
        pendingPayment,
        rpcReachable,
        rpcProvider: Deno.env.get("HELIUS_API_KEY") ? "helius" : "public",
      });
    }

    const {
      collectionId,
      name,
      symbol,
      uri: collectionUri,
      creatorAddress,
      itemsAvailable = 0,
      royaltyPercent = 5,
      items, // [{ name, uri }]
      collectionSecretKey,
      collectionPublicKey,
      collectionPlugins,
      defaultGuards,
      guardGroups,
      // Hidden-settings inputs (preferred)
      manifestRoot, // e.g. "https://gateway.pinata.cloud/ipfs/<CID>" (no trailing slash)
      placeholderName, // e.g. "Lily #"
      collectionType, // legacy
      // Creator pre-payment (rent + platform fee) — verified before deploy
      deployPaymentSignature,
      // Multi-phase config (persisted to collections.phases for the UI)
      phases,
    } = payload;
    collectionIdForError = collectionId;
    paymentSignatureForRefund = deployPaymentSignature;

    if (!collectionId || !creatorAddress || !name) {
      return fail(phase, new Error("Missing required parameters (collectionId, creatorAddress, name)"), 400);
    }

    // Lock solPayment.destination to the creator wallet across defaults + groups.
    // Mirrors the Metaplex Core Candy Machine standard "mint proceeds → creator"
    // pattern. Reject any payload that tries to redirect funds elsewhere.
    phase = "validate-guards";
    const assertDest = (guards: any, label: string) => {
      if (!guards || typeof guards !== "object") return;
      const sp = guards.solPayment;
      if (sp && sp.enabled !== false && sp.destination && String(sp.destination) !== String(creatorAddress)) {
        throw new Error(`solPayment.destination in ${label} must equal creatorAddress`);
      }
    };
    try {
      assertDest(defaultGuards, "defaultGuards");
      if (Array.isArray(guardGroups)) {
        for (const g of guardGroups) assertDest(g?.guards, `group "${g?.label}"`);
      }
    } catch (e) {
      return fail(phase, e, 400);
    }


    // Ownership
    phase = "ownership";
    const supabaseServiceRole = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    supabaseServiceRoleOuter = supabaseServiceRole;
    const { data: existingCollection, error: ownershipError } = await supabaseServiceRole
      .from("collections").select("creator_id").eq("id", collectionId).maybeSingle();
    if (ownershipError) return fail(phase, ownershipError, 500);
    if (!existingCollection) return fail(phase, new Error("Collection not found"), 404);
    if (existingCollection.creator_id !== user.id) return fail(phase, new Error("Forbidden: not the collection owner"), 403);

    // Treasury keypair — STRICT per-network. No silent devnet fallback:
    // if mainnet key is missing on a mainnet deploy we MUST reject before
    // any creator SOL is committed (client preflight should catch this).
    phase = "treasury";
    const devKey = Deno.env.get("DEVNET_TREASURY_PRIVATE_KEY");
    const mainKey = Deno.env.get("TREASURY_PRIVATE_KEY");
    const treasuryKey = network === "mainnet" ? mainKey : devKey;
    if (!treasuryKey) {
      return fail(
        phase,
        new Error(
          network === "mainnet"
            ? "Mainnet launches are temporarily disabled — platform treasury key not configured. No SOL was charged."
            : "Devnet treasury key not configured.",
        ),
        503,
      );
    }
    const effectiveNetwork: "devnet" | "mainnet" = network;

    // Umi — prefer Helius (premium RPC) when configured. Public mainnet RPC
    // is heavily rate-limited and routinely 429s the combined deploy tx.
    phase = "umi";
    const heliusKey = Deno.env.get("HELIUS_API_KEY");
    // One endpoint serves the whole deploy: the first that answers, with the
    // provider's required headers on every lookup, simulation and SDK call.
    const paymentSigForRetry = typeof deployPaymentSignature === "string" ? deployPaymentSignature.trim() : "";
    const paymentUnconfirmed = (message: string) =>
      new Response(
        JSON.stringify({
          ok: false,
          phase: "verify-payment",
          error: message,
          paymentUnverified: true,
          paymentSignature: paymentSigForRetry || null,
        }),
        { status: 503, headers: jsonHeaders },
      );
    let rpcUrl: string;
    try {
      rpcUrl = await pickSolanaRpc(solanaRpcEndpoints(effectiveNetwork, heliusKey));
    } catch (e) {
      console.error(JSON.stringify({ level: "error", phase, error: (e as Error).message }));
      return paymentUnconfirmed(
        "Could not reach Solana to confirm your deploy fee. Your payment is saved — try again and you will not be charged twice.",
      );
    }
    const umi = createUmi(rpcUrl, { httpHeaders: solanaRpcHeaders(rpcUrl) })
      .use(mplCore()).use(mplCandyMachine()).use(mplToolbox());
    const keypair = umi.eddsa.createKeypairFromSecretKey(bs58.decode(treasuryKey));
    umi.use(keypairIdentity(keypair));

    const frontendCreatorPubkey = publicKey(creatorAddress);
    const treasuryAddress = keypair.publicKey;

    // Verify creator pre-payment: SOL transfer with protocol memo from
    // creatorAddress → treasury. Required for any deploy that spends rent.
    phase = "verify-payment";
    // Every deploy spends treasury SOL, so every deploy needs its own verified fee.
    const paymentSig = typeof deployPaymentSignature === "string" ? deployPaymentSignature.trim() : "";
    if (!SOLANA_SIGNATURE.test(paymentSig)) {
      return fail(phase, new Error("A deploy fee payment is required before deploying"), 402);
    }
    let paidLamports = 0;
    try {
      const [{ data: usedRow }, { data: refunded }] = await Promise.all([
        supabaseServiceRole.from("deploy_payments").select("payment_signature,status,collection_id,user_id,deploy_result").eq("payment_signature", paymentSig).maybeSingle(),
        supabaseServiceRole.from("deploy_refunds").select("payment_signature").eq("payment_signature", paymentSig).maybeSingle(),
      ]);
      let used = usedRow;
      // A launch already sent for this fee: ask Solana what became of it
      // instead of charging or deploying a second time.
      const earlier = used?.deploy_result as any;
      if (used && !refunded && used.status === "claimed" && used.collection_id === collectionId &&
        used.user_id === user.id && typeof earlier?.signature === "string" && earlier?.collectionAddress) {
        const outcome = await signatureOutcome(rpcUrl, earlier.signature, earlier.lastValidBlockHeight);
        console.log(`[resume] ${earlier.signature} outcome=${outcome}`);
        if (outcome === "pending") {
          return paymentUnconfirmed(
            "Your launch was sent and Solana is still confirming it. Wait a moment and try again — you will not be charged twice.",
          );
        }
        if (outcome === "confirmed") {
          await supabaseServiceRole.from("deploy_payments").update({ status: "consumed" }).eq("payment_signature", paymentSig);
          await supabaseServiceRole.from("collections").update({
            contract_address: earlier.collectionAddress,
            status: "live",
            candy_machine_address: earlier.candyMachineAddress || null,
            candy_guard_address: earlier.candyGuardAddress || null,
            collection_mint_address: earlier.collectionAddress,
            items_loaded: 0,
            last_deploy_error: null,
          }).eq("id", collectionId);
          const needsItems = !!earlier.candyMachineAddress && !earlier.hiddenSettings;
          return ok({
            collectionAddress: earlier.collectionAddress,
            candyMachineAddress: earlier.candyMachineAddress || null,
            candyGuardAddress: earlier.candyGuardAddress || null,
            signature: earlier.signature,
            itemsLoaded: 0,
            itemsAvailable: itemsAvailable || 0,
            hiddenSettings: !!earlier.hiddenSettings,
            itemsHashHex: earlier.itemsHashHex || null,
            manifestRoot: manifestRoot || null,
            partial: needsItems || (itemsAvailable && 0 < itemsAvailable),
            insertError: needsItems ? "The launch finished after a timeout; its items still need loading." : null,
            network: effectiveNetwork,
            collectionType: collectionType || null,
            resumed: true,
          });
        }
        // Failed or expired: nothing was created, so the fee is free to fund a fresh attempt.
        await supabaseServiceRole.from("deploy_payments").delete().eq("payment_signature", paymentSig).eq("status", "claimed");
        used = null;
      }
      if (used) throw new Error("This deploy fee payment has already been used");
      if (refunded) throw new Error("This deploy fee payment has been refunded");
      const paymentTx = await findTransaction([rpcUrl], paymentSig);
      if (!paymentTx) {
        return paymentUnconfirmed(
          "Your deploy fee is not visible on Solana yet. Wait a moment and try again — you will not be charged twice.",
        );
      }
      paidLamports = checkDeployPayment(paymentTx, {
        creatorAddress: String(creatorAddress),
        treasuryAddress: String(treasuryAddress),
        collectionId: String(collectionId),
        itemsAvailable: Number(itemsAvailable) || 0,
      });
      console.log(`[verify-payment] ok ${paymentSig} ${paidLamports} lamports`);
      paymentVerified = true;
    } catch (e) {
      // An unreachable network says nothing about the payment: keep it for the retry.
      if (e instanceof RpcUnavailableError) {
        console.error(JSON.stringify({ level: "error", phase, error: e.message }));
        return paymentUnconfirmed(
          "Could not reach Solana to confirm your deploy fee. Your payment is saved — try again and you will not be charged twice.",
        );
      }
      return fail(phase, e, 402);
    }


    // Collection signer (optional vanity).
    // IMPORTANT: createCollection requires a Umi `Signer`, NOT a raw `Keypair`.
    // A Keypair lacks `signTransaction`, so passing it directly causes
    // "missing required signature for instruction" on CreateCollectionV2.
    phase = "collection-keypair";
    let collectionKeypair;
    if (collectionSecretKey) {
      const secret = bs58.decode(collectionSecretKey);
      if (secret.length !== 64) return fail(phase, new Error(`Invalid collectionSecretKey length ${secret.length}`), 400);
      collectionKeypair = umi.eddsa.createKeypairFromSecretKey(secret);
      if (collectionPublicKey && collectionKeypair.publicKey !== collectionPublicKey) {
        return fail(phase, new Error("collectionPublicKey does not match supplied secret"), 400);
      }
    } else {
      collectionKeypair = umi.eddsa.generateKeypair();
    }
    const collectionSigner = createSignerFromKeypair(umi, collectionKeypair);
    console.log(`[deploy] collection=${collectionSigner.publicKey} network=${network}`);
    console.log(`[deploy] signers · identity=${umi.identity.publicKey} treasury=${treasuryAddress} collection=${collectionSigner.publicKey}`);

    // Plugins
    phase = "plugins";
    const pluginPayload = buildCollectionPlugins(collectionPlugins?.plugins, {
      royaltyBps: Math.round(Number(royaltyPercent) * 100),
      creator: String(frontendCreatorPubkey),
    });

    // ─── PREFLIGHT AUTHORITY VALIDATION ──────────────────────────────────────
    // Catch InvalidAuthority (mpl-core 0x9) before sending to chain. Core
    // CreateCollectionV2 has no owner account; it accepts only:
    //   [collection signer, updateAuthority, payer signer, systemProgram].
    // Therefore any collection authority surface must resolve to the wallet
    // that is actually signing as payer/update authority (the treasury identity).
    phase = "preflight-authority";
    {
      const intendedAuthority = String(umi.identity.publicKey);
      const updateAuthority = intendedAuthority;
      const payerAuthority = String((umi.payer as any)?.publicKey || umi.identity.publicKey);
      const collectionAccount = String(collectionSigner.publicKey);
      const expectedTreasury = String(treasuryAddress);
      const signerSet = new Set([intendedAuthority, payerAuthority, collectionAccount]);
      const authorityManagedCollectionPlugins = new Set([
        "Royalties",
        "Attributes",
        "VerifiedCreators",
        "UpdateDelegate",
        "ImmutableMetadata",
        "AddBlocker",
      ]);
      const createOnlyCollectionPlugins = new Set([
        "PermanentFreezeDelegate",
        "PermanentTransferDelegate",
        "PermanentBurnDelegate",
        "BubblegumV2",
        "Edition",
        "PermanentFreezeExecute",
      ]);

      console.log(`[preflight] umi.identity.publicKey=${intendedAuthority}`);
      console.log(`[preflight] collectionSigner.publicKey=${collectionAccount}`);
      console.log(`[preflight] collection authority=${updateAuthority}`);
      console.log(`[preflight] update authority=${updateAuthority}`);
      console.log(`[preflight] owner authority=<none: Core collections do not have an owner account>`);
      console.log(`[preflight] payer authority=${payerAuthority}`);
      console.log(`[preflight] expectedTreasury=${expectedTreasury}`);
      console.log(`[preflight] signers in tx: ${[...signerSet].join(", ")}`);

      if (intendedAuthority !== expectedTreasury) {
        return fail(
          "preflight-authority",
          new Error(
            `Identity / treasury mismatch — umi.identity=${intendedAuthority} but TREASURY_PRIVATE_KEY resolves to ${expectedTreasury}. Refusing to build CreateCollectionV2.`,
          ),
          500,
        );
      }
      if (payerAuthority !== intendedAuthority) {
        return fail(
          "preflight-authority",
          new Error(
            `Payer / update authority mismatch — payer=${payerAuthority} but updateAuthority=${intendedAuthority}. CreateCollectionV2 must be signed by the same wallet used as update authority.`,
          ),
          500,
        );
      }
      if (!collectionAccount || collectionAccount === intendedAuthority) {
        return fail(
          "preflight-authority",
          new Error(`Collection signer must be a distinct fresh keypair (got ${collectionAccount || "<empty>"}).`),
          400,
        );
      }
      if (typeof (collectionSigner as any).signTransaction !== "function") {
        return fail(
          "preflight-authority",
          new Error("collectionSigner is not a valid Umi Signer — missing signTransaction()."),
          500,
        );
      }
      if (await umi.rpc.accountExists(collectionSigner.publicKey, { commitment: "confirmed" })) {
        return fail(
          "preflight-authority",
          new Error(`Collection account ${collectionAccount} already exists on-chain. Generate a fresh collection address before deploying.`),
          409,
        );
      }

      // Sanitize collection plugin authorities. Owner-managed plugin authority
      // is invalid for collections because CreateCollectionV2 has no owner.
      // Address authority is also unsafe here unless it resolves to the signing
      // update authority account; normalize it to UpdateAuthority to keep the
      // authority relationship unambiguous for mpl-core.
      for (let i = pluginPayload.length - 1; i >= 0; i--) {
        const plugin = pluginPayload[i];
        const type = String(plugin?.type || "");
        const isAuthorityManaged = authorityManagedCollectionPlugins.has(type);
        const isCreateOnly = createOnlyCollectionPlugins.has(type);

        if (!isAuthorityManaged && !isCreateOnly) {
          console.warn(`[preflight] removing ${type || "<unknown>"} plugin: not valid on Core collections / no collection owner authority`);
          pluginPayload.splice(i, 1);
          continue;
        }

        const auth = plugin.authority;
        const authType = auth?.type || auth?.__kind || (auth?.address ? "Address" : undefined);
        const authAddress = auth?.address ? String(auth.address) : undefined;

        console.log(`[preflight] plugin ${type} authority=${authType || "<default>"}${authAddress ? `:${authAddress}` : ""}`);

        if (isAuthorityManaged) {
          if (authType === "Owner") {
            console.warn(`[preflight] ${type}: Owner authority is invalid for collections → using UpdateAuthority ${updateAuthority}`);
          } else if (authType === "Address" && authAddress !== updateAuthority) {
            console.warn(`[preflight] ${type}: Address authority ${authAddress} is not the signing update authority → using UpdateAuthority ${updateAuthority}`);
          } else if (authType === "None") {
            console.warn(`[preflight] ${type}: None authority is invalid for authority-managed collection plugin → using UpdateAuthority ${updateAuthority}`);
          }
          plugin.authority = { type: "UpdateAuthority" };
        } else if (authType === "Owner" || (authType === "Address" && authAddress && !signerSet.has(authAddress))) {
          console.warn(`[preflight] ${type}: removing invalid create-only authority ${authType}${authAddress ? `:${authAddress}` : ""}`);
          delete plugin.authority;
        }

        if (plugin.type === "VerifiedCreators" && Array.isArray(plugin.signatures)) {
          plugin.signatures = plugin.signatures.map((s: any) => {
            const addr = String(s.address);
            if (s.verified) {
              console.warn(`[preflight] VerifiedCreators: forcing verified=false for ${addr}; CreateCollectionV2 only signs as collection/update/payer, not as a separate creator verifier`);
              return { address: s.address, verified: false };
            }
            return s;
          });
        }
        if (plugin.type === "Royalties" && Array.isArray(plugin.creators)) {
          // Royalties creators do NOT need to sign, but any stray `verified`
          // field gets rejected by mpl-core. Strip it.
          plugin.creators = plugin.creators.map((cr: any) => ({
            address: cr.address,
            percentage: cr.percentage,
          }));
          const totalPct = plugin.creators.reduce((sum: number, cr: any) => sum + Number(cr.percentage || 0), 0);
          if (totalPct !== 100) {
            console.warn(`[preflight] Royalties creators percentage sum=${totalPct} ≠ 100, normalizing to single fallback`);
            plugin.creators = [{ address: publicKey(String(frontendCreatorPubkey)), percentage: 100 }];
          }
        }
      }
      console.log(`[preflight] plugin authority validation passed (${pluginPayload.length} plugins)`);
    }

    // 1) Create collection
    phase = "build-collection";
    const collectionUpdateAuthority = umi.identity.publicKey;
    let builder = createCollection(umi, {
      collection: collectionSigner,
      updateAuthority: collectionUpdateAuthority,
      name,
      uri: collectionUri || "",
      plugins: pluginPayload,
    });

    // 2) Candy Machine (only when itemsAvailable > 0)
    let candyMachineAddress = "";
    let candyGuardAddress = "";
    let usingHidden = false;
    let itemsHashHex: string | null = null;

    if (itemsAvailable > 0) {
      phase = "candy-machine";
      const candyMachineSigner = umi.eddsa.generateKeypair();
      const candyGuardSigner = umi.eddsa.generateKeypair();
      candyMachineAddress = candyMachineSigner.publicKey;
      candyGuardAddress = findCandyGuardPda(umi, { base: candyGuardSigner.publicKey })[0];

      // Prefer hidden settings whenever we have a manifest root.
      // Falls back to configLineSettings + addConfigLines only when no root supplied.
      const root = (manifestRoot ? String(manifestRoot).replace(/\/+$/, "") : null);
      const cmArgs: any = {
        candyMachine: candyMachineSigner,
        collection: collectionSigner.publicKey,
        collectionUpdateAuthority: umi.identity,
        itemsAvailable: BigInt(itemsAvailable),
      };

      if (root) {
        // Build canonical hash from supplied items list (i:name:uri|…)
        const list = Array.isArray(items) ? items : [];
        const preImage = list
          .map((it: any, i: number) => `${i}:${it?.name || `${name} #${i}`}:${root}/${i}.json`)
          .join("|") || `${name}:${itemsAvailable}`;
        const hashBytes = await sha256Bytes(preImage);
        itemsHashHex = Array.from(hashBytes).map((b) => b.toString(16).padStart(2, "0")).join("");

        const phName = String(placeholderName || `${String(name).slice(0, 22)} #`).slice(0, 32);
        cmArgs.hiddenSettings = some({
          name: phName,
          uri: `${root}/$ID$.json`.slice(0, 200),
          hash: hashBytes,
        });
        usingHidden = true;
        console.log(`[cm] hiddenSettings root=${root} placeholder=${phName} itemsHash=${itemsHashHex.slice(0, 16)}…`);
      } else {
        cmArgs.configLineSettings = some({
          prefixName: "",
          nameLength: 32,
          prefixUri: "",
          uriLength: 200,
          isSequential: false,
        });
        console.log(`[cm] configLineSettings (legacy — no manifestRoot supplied)`);
      }

      builder = builder.add(createCandyMachine(umi, cmArgs));

      // 3) Guards
      phase = "guards";
      const defaults = buildGuardSet(defaultGuards);
      if (!defaults.botTax) defaults.botTax = some({ lamports: sol(0.01), lastInstruction: true });

      const groupsPayload = Array.isArray(guardGroups) && guardGroups.length > 0
        ? guardGroups.map((g: any) => ({
            label: String(g.label || "").slice(0, 32),
            guards: buildGuardSet(g.guards),
          }))
        : undefined;

      const guardArgs: any = { base: candyGuardSigner, guards: defaults };
      if (groupsPayload) guardArgs.groups = groupsPayload;

      builder = builder.add(createCandyGuard(umi, guardArgs));
      builder = builder.add(
        wrap(umi, {
          candyGuard: candyGuardAddress,
          candyMachine: candyMachineSigner.publicKey,
          candyMachineAuthority: umi.identity,
        }),
      );
    }

    // ─── SIMULATE (dry-run before any state change) ──────────────────────────
    // If simulation fails, the on-chain create would also fail. Surface the
    // error here so the existing refund flow can reverse the SOL pre-payment
    // before we burn rent on a doomed CreateCollectionV2.
    phase = "simulate";
    {
      const sim = await simulateUmiBuilder(umi, builder, rpcUrl, "create-collection+cm+guard");
      if (!sim.ok) {
        return new Response(
          JSON.stringify({
            ok: false,
            phase,
            error: sim.error,
            logs: sim.logs,
            refundable: true,
            paymentSignature: deployPaymentSignature || null,
          }),
          { status: 400, headers: jsonHeaders },
        );
      }
    }

    // Send — `skipPreflight: false` so real on-chain errors surface in logs
    // instead of being masked. Add jitter between batches to dodge mainnet
    // RPC rate limits when called repeatedly.
    phase = "claim-payment";
    {
      // The ledger's primary key lets exactly one deploy use a payment.
      const { error: claimError } = await supabaseServiceRole.from("deploy_payments").insert({
        payment_signature: paymentSig, collection_id: collectionId, user_id: user.id,
        network: effectiveNetwork, lamports: paidLamports,
      });
      if (claimError) {
        paymentVerified = false;
        return fail(phase, new Error(claimError.code === "23505"
          ? "This deploy fee payment has already been used"
          : "Could not record the deploy fee payment"), claimError.code === "23505" ? 409 : 500);
      }
      paymentClaimed = true;
      // A refund that started meanwhile wins: release the payment and stop.
      const { data: refundRow } = await supabaseServiceRole.from("deploy_refunds")
        .select("payment_signature").eq("payment_signature", paymentSig).maybeSingle();
      if (refundRow) {
        await supabaseServiceRole.from("deploy_payments").delete().eq("payment_signature", paymentSig).eq("status", "claimed");
        paymentClaimed = false;
        paymentVerified = false;
        return fail(phase, new Error("This deploy fee payment has been refunded"), 402);
      }
    }

    phase = "send";

    try {
      const required = builder.items.flatMap((it: any) => it.signers || []);
      const uniq = Array.from(new Set(required.map((s: any) => String(s.publicKey))));
      const actualSignerSet = new Set(uniq);
      console.log(`[deploy] CreateCollectionV2 accounts · collection=${collectionSigner.publicKey} updateAuthority=${collectionUpdateAuthority} payer=${(umi.payer as any)?.publicKey || umi.identity.publicKey} owner=<none>`);
      console.log(`[deploy] required signers (${uniq.length}): ${uniq.join(", ")}`);
      console.log(`[deploy] identity signer: ${umi.identity.publicKey}`);
      console.log(`[deploy] signer check · identityPresent=${actualSignerSet.has(String(umi.identity.publicKey))} collectionPresent=${actualSignerSet.has(String(collectionSigner.publicKey))} updateAuthorityIsIdentity=${String(collectionUpdateAuthority) === String(umi.identity.publicKey)}`);
    } catch (_) { /* debug-only */ }
    console.log(`[deploy] phase=send · combined tx (collection + candy machine + guard + wrap)`);
    // Once broadcast the treasury may have spent rent, so the payment stays used
    // unless the network clearly rejected the transaction before it was sent.
    let signature: Uint8Array;
    try {
      ({ signature } = await sendUmiAndConfirm(umi, builder, rpcUrl, {
        skipPreflight: false,
        // What was sent is written down first, so a timeout can be picked up later.
        beforeBroadcast: async (sent) => {
          const { error: noteError } = await supabaseServiceRole.from("deploy_payments").update({
            deploy_result: {
              signature: sent.signature,
              lastValidBlockHeight: sent.lastValidBlockHeight,
              collectionAddress: String(collectionSigner.publicKey),
              candyMachineAddress: candyMachineAddress || null,
              candyGuardAddress: candyGuardAddress || null,
              hiddenSettings: usingHidden,
              itemsHashHex,
            },
          }).eq("payment_signature", paymentSig);
          if (noteError) throw new Error("Could not record the launch before sending it");
          onChainCreated = true;
        },
      }));
    } catch (sendError) {
      // Rejected, failed or expired: nothing was created, the payment is released.
      if (
        sendError instanceof TransactionFailedError || sendError instanceof TransactionExpiredError ||
        /simulation failed|blockhash not found/i.test((sendError as Error)?.message || "")
      ) onChainCreated = false;
      if (sendError instanceof ConfirmationPendingError) {
        console.error(JSON.stringify({ level: "error", phase, error: sendError.message, signature: sendError.signature }));
        return paymentUnconfirmed(
          "Your launch was sent and Solana is still confirming it. Wait a moment and try again — you will not be charged twice.",
        );
      }
      throw sendError;
    }
    await supabaseServiceRole.from("deploy_payments").update({ status: "consumed" }).eq("payment_signature", paymentSig);
    console.log(`[deploy] phase=send · tx ${bs58.encode(signature)} confirmed`);


    // Optional: addConfigLines only if we did NOT use hidden settings
    let itemsLoaded = 0;
    let insertError: string | null = null;
    if (candyMachineAddress && !usingHidden && Array.isArray(items) && items.length > 0) {
      phase = "insert-items";
      try {
        const cmPubkey = publicKey(candyMachineAddress);
        const validated = items
          .filter((it: any) => it && typeof it.name === "string" && typeof it.uri === "string")
          .map((it: any) => ({ name: String(it.name).slice(0, 32), uri: String(it.uri).slice(0, 200) }));
        const BATCH = 10;
        for (let i = 0; i < validated.length; i += BATCH) {
          const batch = validated.slice(i, i + BATCH);
          console.log(`[deploy] phase=insert-items · batch ${i / BATCH + 1} (${i}-${i + batch.length})`);
          const aclBuilder = addConfigLines(umi, { candyMachine: cmPubkey, index: i, configLines: batch })
            .add(setComputeUnitPrice(umi, { microLamports: 100_000 }))
            .add(setComputeUnitLimit(umi, { units: 800_000 }));
          // Dry-run the FIRST batch only — subsequent batches are identical-shape
          // and would just waste RPC calls. A first-batch failure is enough to
          // signal a misconfigured candy machine.
          if (i === 0) {
            const sim = await simulateUmiBuilder(umi, aclBuilder, rpcUrl, `addConfigLines#${i}`);
            if (!sim.ok) {
              insertError = sim.error;
              console.error(`[insert] simulate failed at batch 0: ${sim.error}`);
              break;
            }
          }
          await sendUmiAndConfirm(umi, aclBuilder, rpcUrl, { skipPreflight: false });
          itemsLoaded = i + batch.length;
          // 250ms jitter between batches to avoid mainnet RPC rate-limit.
          if (i + BATCH < validated.length) {
            await new Promise((r) => setTimeout(r, 250));
          }
        }


      } catch (e: any) {
        insertError = e?.message || String(e);
        console.error(`[insert] failed at ${itemsLoaded}/${items.length}: ${insertError}`);
      }
    } else if (usingHidden) {
      itemsLoaded = Number(itemsAvailable) || 0;
    }

    // Persist
    phase = "persist";
    // Build UI-facing phases JSON from the supplied phase array (or the guard groups).
    let phasesForUi: any[] | null = null;
    try {
      const src = Array.isArray(phases) && phases.length > 0
        ? phases
        : (Array.isArray(guardGroups) ? guardGroups.map((g: any, i: number) => ({
            id: g?.label || `phase-${i}`,
            name: g?.label || `Phase ${i + 1}`,
            price: String(g?.guards?.solPayment?.amount ?? 0),
            maxPerWallet: g?.guards?.mintLimit?.limit ?? 0,
            startTime: g?.guards?.startDate?.date ?? null,
            endTime: g?.guards?.endDate?.date ?? null,
            requiresAllowlist: !!g?.guards?.allowList,
          })) : []);
      phasesForUi = src.map((p: any, i: number) => ({
        id: String(p.id ?? `phase-${i}`),
        name: String(p.name ?? p.id ?? `Phase ${i + 1}`),
        price: String(p.price ?? p.payment?.amount ?? 0),
        maxPerWallet: Number(p.maxPerWallet ?? 0),
        supply: Number(p.supply ?? itemsAvailable ?? 0),
        startTime: p.startTime ? new Date(p.startTime).toISOString() : null,
        endTime: p.endTime ? new Date(p.endTime).toISOString() : null,
        requiresAllowlist: !!(p.requiresAllowlist ?? p.merkleRoot),
        candyMachineAddress: candyMachineAddress || null,
        timezone: p.timezone || 'UTC',
      }));
    } catch (e) {
      console.warn('[persist] failed to normalize phases for UI:', (e as any)?.message);
    }

    await supabaseServiceRole.from("collections").update({
      contract_address: collectionSigner.publicKey,
      status: "live",
      candy_machine_address: candyMachineAddress || null,
      candy_guard_address: candyGuardAddress || null,
      collection_mint_address: collectionSigner.publicKey,
      items_loaded: itemsLoaded,
      last_deploy_error: null,
      ...(phasesForUi && phasesForUi.length > 0 ? { phases: phasesForUi } : {}),
    }).eq("id", collectionId);

    return ok({
      collectionAddress: collectionSigner.publicKey,
      candyMachineAddress: candyMachineAddress || null,
      candyGuardAddress: candyGuardAddress || null,
      signature: bs58.encode(signature),
      itemsLoaded,
      itemsAvailable: itemsAvailable || 0,
      pluginsApplied: pluginPayload.map((p: any) => p.type),
      hiddenSettings: usingHidden,
      itemsHashHex,
      manifestRoot: manifestRoot || null,
      partial: !!insertError || (itemsAvailable && itemsLoaded < itemsAvailable),
      insertError,
      network: effectiveNetwork,
      collectionType: collectionType || null,
    });
  } catch (error) {
    // If we already verified the creator's deploy fee but the on-chain
    // build/send failed, surface this so the client can issue an automatic
    // refund instead of silently losing the artist's SOL.
    const message = (error as any)?.message || String(error);
    const stack = (error as any)?.stack;
    console.error(JSON.stringify({ level: "error", phase, error: message, stack }));
    if (paymentClaimed && !onChainCreated && supabaseServiceRoleOuter && paymentSignatureForRefund) {
      // Nothing was broadcast: release the payment so the creator can be refunded or retry.
      try {
        await supabaseServiceRoleOuter.from("deploy_payments").delete()
          .eq("payment_signature", String(paymentSignatureForRefund).trim()).eq("status", "claimed");
      } catch (_) { /* best-effort */ }
    }
    if (supabaseServiceRoleOuter && collectionIdForError) {
      try {
        await supabaseServiceRoleOuter
          .from("collections")
          .update({ last_deploy_error: `[${phase}] ${message}`.slice(0, 1000) })
          .eq("id", collectionIdForError);
      } catch (_) { /* best-effort */ }
    }
    return new Response(
      JSON.stringify({
        ok: false,
        phase,
        error: message,
        refundable: paymentVerified === true && !onChainCreated && !!paymentSignatureForRefund,
        paymentSignature: paymentSignatureForRefund || null,
        collectionId: collectionIdForError || null,
      }),
      { status: 500, headers: jsonHeaders },
    );
  }
});
