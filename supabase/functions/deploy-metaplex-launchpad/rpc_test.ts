// Live check that the launch service's Solana lookups answer on both networks.
import { findTransaction, pickSolanaRpc, solanaRpcCall, solanaRpcEndpoints } from "../_shared/solanaRpc.ts";

const key = Deno.env.get("HELIUS_API_KEY");
const UNKNOWN_SIGNATURE = "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

for (const network of ["devnet", "mainnet"] as const) {
  Deno.test(`${network}: lookups answer and an unknown payment reads as missing, not as an error`, async () => {
    const endpoints = solanaRpcEndpoints(network, key);
    const picked = await pickSolanaRpc(endpoints);
    console.log(`[rpc-check] ${network} key=${key ? "set" : "missing"} served-by=${new URL(picked).hostname}`);
    if (key) {
      // The preferred provider alone, to show whether it accepts the server's request.
      try {
        await solanaRpcCall([endpoints[0]], "getLatestBlockhash", [{ commitment: "confirmed" }]);
        console.log(`[rpc-check] ${network} preferred provider: ok`);
      } catch (e) {
        console.log(`[rpc-check] ${network} preferred provider: ${(e as Error).message}`);
      }
    }
    const tx = await findTransaction([picked], UNKNOWN_SIGNATURE, { attempts: 1 });
    if (tx !== null) throw new Error("expected no transaction");
  });
}
