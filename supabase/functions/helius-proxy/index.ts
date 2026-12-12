import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCallerWallets } from "../_shared/callerWallets.ts";
import { fetchSplTokenAccounts, fetchSolBalance, type SplNetwork } from "./splTokens.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const HELIUS_BASE = "https://api.helius.xyz";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Every paid-provider action requires a verified session before outbound work.
  const unauthorized = () =>
    new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return unauthorized();
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return unauthorized();
  const authClient = createClient(supabaseUrl, anonKey,
    { global: { headers: { Authorization: authHeader } } });
  let callerId = "";
  try {
    const { data, error } = await authClient.auth.getUser(authHeader.slice(7).trim());
    if (error || !data?.user || data.user.is_anonymous) return unauthorized();
    callerId = data.user.id;
  } catch { return unauthorized(); }

  // Wallet lookups spend the paid provider quota, so the target is bound to
  // wallets saved on the caller's own account, never a request-chosen address.
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const ownsWallet = async (wallet: string) => {
    if (!serviceKey || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) return false;
    try {
      const wallets = await getCallerWallets(createClient(supabaseUrl, serviceKey), callerId);
      return wallets.has(wallet);
    } catch { return false; }
  };
  const notYourWallet = () =>
    new Response(JSON.stringify({ error: "Link this wallet to your account first" }), {
      status: 403,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  const balanceAction = new URL(req.url).searchParams.get("action");
  if (balanceAction === "spl-tokens" || balanceAction === "sol-balance") {
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
      status, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    let body: { owner?: unknown; network?: unknown };
    try { body = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
    if (!body || typeof body.owner !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(body.owner)) {
      return json({ error: "Invalid wallet" }, 400);
    }
    if (body.network !== "mainnet" && body.network !== "devnet" && body.network !== "testnet") {
      return json({ error: "Invalid network" }, 400);
    }
    if (!(await ownsWallet(body.owner))) return notYourWallet();
    if (body.network !== "mainnet") {
      const { data: admin, error } = await authClient.rpc("has_role", { _user_id: callerId, _role: "admin" });
      if (error || admin !== true) return json({ error: "Test networks require admin access" }, 403);
    }
    try {
      if (balanceAction === "sol-balance") {
        const lamports = await fetchSolBalance(body.owner, body.network as SplNetwork, Deno.env.get("HELIUS_API_KEY"));
        return json({ lamports });
      }
      const accounts = await fetchSplTokenAccounts(body.owner, body.network as SplNetwork, Deno.env.get("HELIUS_API_KEY"));
      return json({ accounts });
    } catch {
      return json({ error: "Token balances are temporarily unavailable. Try again shortly." }, 502);
    }
  }

  // On-chain holdings are public data, but access to our paid provider is not.
  if (new URL(req.url).searchParams.get("action") === "assets-by-owner") {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const key = Deno.env.get("HELIUS_API_KEY");
    const endpoints = [
      Deno.env.get("SOLANA_RPC_URL"),
      key ? `https://mainnet.helius-rpc.com/?api-key=${key}` : undefined,
    ].filter((u): u is string => !!u && u.startsWith("https://"));
    if (!endpoints.length) return json({ error: "No DAS endpoint configured" }, 500);
    let body: any = {};
    try { body = await req.json(); } catch { /* ignore */ }
    const owner = String(body.owner || "");
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) return json({ error: "Invalid owner" }, 400);
    if (!(await ownsWallet(owner))) return notYourWallet();
    const page = Math.max(1, Math.min(100, Number(body.page) || 1));
    const limit = Math.max(1, Math.min(1000, Number(body.limit) || 50));
    let lastErr = "";
    for (const ep of endpoints) {
      const r = await fetch(ep, {
        method: "POST",
        // Helius keys with allowed-domain rules check Origin
        headers: { "Content-Type": "application/json", Origin: "https://th3lilypad.com" },
        body: JSON.stringify({
          jsonrpc: "2.0", id: "lily", method: "getAssetsByOwner",
          params: { ownerAddress: owner, page, limit, sortBy: { sortBy: "created", sortDirection: "desc" } },
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && !data.error && data.result) return json(data.result);
      lastErr = data.error?.message || `status ${r.status}`;
      console.warn("DAS endpoint failed:", lastErr);
    }
    return json({ error: `NFT indexer unavailable (${lastErr})` }, 502);
  }

  const heliusKey = Deno.env.get("HELIUS_API_KEY");
  if (!heliusKey) {
    return new Response(
      JSON.stringify({ error: "HELIUS_API_KEY not configured" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  try {
    const url = new URL(req.url);
    // Action is encoded as a query param so we don't depend on function path routing.
    // - action=address-history & address=<addr>  -> GET /v0/addresses/:addr/transactions
    // - action=parse-transactions                -> POST /v0/transactions (body forwarded)
    const action = url.searchParams.get("action");

    if (action === "address-history") {
      const address = url.searchParams.get("address");
      if (!address) {
        return new Response(
          JSON.stringify({ error: "Missing address" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (!(await ownsWallet(address))) return notYourWallet();
      const target = `${HELIUS_BASE}/v0/addresses/${encodeURIComponent(address)}/transactions?api-key=${heliusKey}`;
      const r = await fetch(target);
      const text = await r.text();
      return new Response(text, {
        status: r.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "parse-transactions") {
      const body = await req.text();
      const target = `${HELIUS_BASE}/v0/transactions?api-key=${heliusKey}`;
      const r = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const text = await r.text();
      return new Response(text, {
        status: r.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ error: "Unknown action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    console.error("helius-proxy error:", err);
    return new Response(
      JSON.stringify({ error: err?.message || "Proxy error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
