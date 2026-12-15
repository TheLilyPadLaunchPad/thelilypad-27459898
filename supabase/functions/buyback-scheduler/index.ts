// Reward pool scheduler — cron-invoked worker
//
// The platform is SOL-only: the pool is held and paid in native SOL and is
// never swapped into another token. Payouts go to the leaderboard's top traders
// through `reward-payouts`, where an admin signs each one from their own wallet.
// This worker only reports what is queued and never moves funds.
//
// Auth: callable with the cron secret only, so external traffic can't trigger it.

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SCHEDULER_SECRET = Deno.env.get("BUYBACK_SCHEDULER_SECRET") ?? "";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // Verify cron secret (set when pg_cron calls this function)
  const provided =
    req.headers.get("x-scheduler-secret") ??
    new URL(req.url).searchParams.get("secret");
  if (!SCHEDULER_SECRET || provided !== SCHEDULER_SECRET) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Report what is waiting without claiming it, so nothing is marked run or failed.
  const { count, error } = await supabase
    .from("buyback_events")
    .select("id", { count: "exact", head: true })
    .eq("status", "queued");
  if (error) console.error("[Scheduler] count error:", error.message);

  return new Response(JSON.stringify({ processed: 0, mode: "sol_only_hold", waiting: count ?? null }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });
});
