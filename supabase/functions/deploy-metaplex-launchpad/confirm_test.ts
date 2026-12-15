// Live check on Devnet: a platform-signed transaction is sent through the
// provider and recognised as landed without the live socket.
import { createUmi } from "npm:@metaplex-foundation/umi-bundle-defaults@1.4.1";
import { keypairIdentity, lamports } from "npm:@metaplex-foundation/umi@1.4.1";
import { mplToolbox, transferSol } from "npm:@metaplex-foundation/mpl-toolbox@0.10.0";
import bs58 from "npm:bs58@6.0.0";
import { sendUmiAndConfirm, signatureOutcome } from "../_shared/confirmSignature.ts";
import { pickSolanaRpc, solanaRpcEndpoints, solanaRpcHeaders } from "../_shared/solanaRpc.ts";

Deno.test("devnet: a sent transaction is confirmed over plain requests", async () => {
  const key = Deno.env.get("DEVNET_TREASURY_PRIVATE_KEY");
  if (!key) throw new Error("devnet key missing");
  const rpcUrl = await pickSolanaRpc(solanaRpcEndpoints("devnet", Deno.env.get("HELIUS_API_KEY")));
  console.log(`[confirm-check] served-by=${new URL(rpcUrl).hostname}`);
  const umi = createUmi(rpcUrl, { httpHeaders: solanaRpcHeaders(rpcUrl) }).use(mplToolbox());
  umi.use(keypairIdentity(umi.eddsa.createKeypairFromSecretKey(bs58.decode(key))));
  const started = Date.now();
  // One lamport from the platform's Devnet wallet back to itself.
  const { signatureText } = await sendUmiAndConfirm(
    umi, transferSol(umi, { destination: umi.identity.publicKey, amount: lamports(1) }), rpcUrl,
  );
  console.log(`[confirm-check] confirmed ${signatureText} in ${Date.now() - started}ms`);
  if ((await signatureOutcome(rpcUrl, signatureText)) !== "confirmed") throw new Error("expected confirmed");
});

Deno.test("devnet: the launch that was reported expired reads as confirmed", async () => {
  const rpcUrl = await pickSolanaRpc(solanaRpcEndpoints("devnet", Deno.env.get("HELIUS_API_KEY")));
  const outcome = await signatureOutcome(
    rpcUrl, "6Nw7hbJsY9KEQtPxz9Uhq1KCXf1yYXHwDJp4XnFWFY9Z6bbjoURi2y7jTpGMsqrP28bVZn4cDcWmLSY8CX1Qqp8", 1,
  );
  if (outcome !== "confirmed") throw new Error(`expected confirmed, got ${outcome}`);
});
