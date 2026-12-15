/**
 * Sends an already-signed marketplace transaction to the listing's network and
 * waits for it to confirm. The browser never talks to a Solana node itself:
 * public Mainnet nodes refuse browser requests, so a flow that only worked on
 * Devnet would break on Mainnet.
 */
import { solanaRpcHeaders as marketplaceRpcHeaders } from "./solanaRpc.ts";

export class RelayError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

async function rpc(rpcUrl: string, method: string, params: unknown[]): Promise<any> {
  let res: Response;
  try {
    res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...marketplaceRpcHeaders(rpcUrl) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new RelayError("The Solana network is not answering. Try again.", 502);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new RelayError("The Solana network is not answering. Try again.", 502);
  return body;
}

/** Turns a node's rejection into something a member can act on. */
export function rejectionMessage(raw: string): string {
  if (/already been processed/i.test(raw)) return "";
  if (/insufficient|custom program error: 0x1\b|no record of a prior credit/i.test(raw))
    return "Your wallet doesn't have enough SOL on this network to cover it.";
  if (/blockhash not found|block height exceeded|expired/i.test(raw))
    return "That took too long to approve. Please try again.";
  return "The network rejected this transaction. Please try again.";
}

/** Broadcasts and waits up to ~20s. `confirmed: false` means "sent, still pending". */
export async function relaySignedTransaction(rpcUrl: string, base64Tx: string, signature: string): Promise<{ confirmed: boolean }> {
  const sent = await rpc(rpcUrl, "sendTransaction", [base64Tx, { encoding: "base64", preflightCommitment: "confirmed", maxRetries: 3 }]);
  if (sent.error) {
    const message = rejectionMessage(String(sent.error.message || ""));
    if (message) {
      console.error("relay rejected", String(sent.error.message || "").slice(0, 300));
      throw new RelayError(message, 400);
    }
  }
  for (let i = 0; i < 20; i++) {
    const res = await rpc(rpcUrl, "getSignatureStatuses", [[signature], { searchTransactionHistory: true }]);
    const status = res.result?.value?.[0];
    if (status?.err) throw new RelayError("The transaction failed on chain. Nothing was charged beyond the network fee.", 400);
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return { confirmed: true };
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { confirmed: false };
}
