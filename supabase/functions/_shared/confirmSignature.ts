/**
 * Sends platform-signed transactions and learns their outcome by asking the
 * network over plain requests. The SDKs' own "send and confirm" listens on a
 * live socket that the paid provider refuses, so a transaction that landed was
 * reported as expired. No runtime-specific imports: the project's tests load this.
 */
import { RpcUnavailableError, solanaRpcCall } from "./solanaRpc.ts";

type FetchLike = typeof fetch;
export type SignatureOutcome = "confirmed" | "failed" | "expired" | "pending";

/** Landed but failed on chain: nothing it tried to do happened. */
export class TransactionFailedError extends Error {
  constructor(public signature: string) { super("The transaction failed on Solana and changed nothing."); }
}
/** Never landed and can no longer land. */
export class TransactionExpiredError extends Error {
  constructor(public signature: string) { super("Solana did not accept the transaction in time. Nothing was created."); }
}
/** Sent, outcome not known yet: it may still land. */
export class ConfirmationPendingError extends Error {
  constructor(public signature: string) { super("The transaction was sent but Solana has not confirmed it yet."); }
}

async function readStatus(rpcUrl: string, signature: string, fetchImpl?: FetchLike): Promise<SignatureOutcome | null> {
  const { body } = await solanaRpcCall([rpcUrl], "getSignatureStatuses", [[signature], { searchTransactionHistory: true }], fetchImpl);
  if (body?.error) throw new RpcUnavailableError();
  const status = body?.result?.value?.[0];
  if (!status) return null;
  if (status.err) return "failed";
  return status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized" ? "confirmed" : "pending";
}

/**
 * One reading of a sent transaction. "expired" is returned only when the
 * network has moved past the last block that could include it and it is still
 * unknown after a second look.
 */
export async function signatureOutcome(
  rpcUrl: string,
  signature: string,
  lastValidBlockHeight?: number | null,
  fetchImpl?: FetchLike,
): Promise<SignatureOutcome> {
  const first = await readStatus(rpcUrl, signature, fetchImpl);
  if (first) return first;
  if (!lastValidBlockHeight) return "pending";
  const { body } = await solanaRpcCall([rpcUrl], "getBlockHeight", [{ commitment: "confirmed" }], fetchImpl);
  if (body?.error || typeof body?.result !== "number") throw new RpcUnavailableError();
  if (body.result <= Number(lastValidBlockHeight)) return "pending";
  // It may have landed in the last valid block between the two reads.
  return (await readStatus(rpcUrl, signature, fetchImpl)) ?? "expired";
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolves once confirmed; throws one of the three errors above otherwise. */
export async function waitForSignature(
  rpcUrl: string,
  signature: string,
  options: { lastValidBlockHeight?: number | null; timeoutMs?: number; intervalMs?: number; fetchImpl?: FetchLike } = {},
): Promise<void> {
  const deadline = Date.now() + (options.timeoutMs ?? 90_000);
  const interval = options.intervalMs ?? 1500;
  for (;;) {
    let outcome: SignatureOutcome = "pending";
    try {
      outcome = await signatureOutcome(rpcUrl, signature, options.lastValidBlockHeight, options.fetchImpl);
    } catch (e) {
      // A missed reading says nothing about the transaction: keep asking.
      if (!(e instanceof RpcUnavailableError)) throw e;
    }
    if (outcome === "confirmed") return;
    if (outcome === "failed") throw new TransactionFailedError(signature);
    if (outcome === "expired") throw new TransactionExpiredError(signature);
    if (Date.now() + interval > deadline) throw new ConfirmationPendingError(signature);
    await wait(interval);
  }
}

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = "";
  while (n > 0n) { out = ALPHABET[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; out = "1" + out; }
  return out;
}

export type SentInfo = { signature: string; lastValidBlockHeight: number };

/** Umi builder: sign, optionally record the signature, broadcast, then confirm over requests. */
export async function sendUmiAndConfirm(
  // deno-lint-ignore no-explicit-any
  umi: any, builder: any, rpcUrl: string,
  options: { skipPreflight?: boolean; beforeBroadcast?: (info: SentInfo) => Promise<void>; onBroadcast?: () => void; timeoutMs?: number } = {},
): Promise<{ signature: Uint8Array; signatureText: string }> {
  const withBlockhash = await builder.setLatestBlockhash(umi);
  const lastValidBlockHeight = Number(withBlockhash.options?.blockhash?.lastValidBlockHeight) || 0;
  const transaction = await withBlockhash.buildAndSign(umi);
  const signature: Uint8Array = transaction.signatures[0];
  const signatureText = base58(signature);
  await options.beforeBroadcast?.({ signature: signatureText, lastValidBlockHeight });
  await umi.rpc.sendTransaction(transaction, { skipPreflight: options.skipPreflight ?? false });
  options.onBroadcast?.();
  await waitForSignature(rpcUrl, signatureText, { lastValidBlockHeight: lastValidBlockHeight || null, timeoutMs: options.timeoutMs });
  return { signature, signatureText };
}

/** web3.js transaction: same sequence for functions that do not use Umi. */
export async function sendWeb3AndConfirm(
  // deno-lint-ignore no-explicit-any
  connection: any, transaction: any, signers: any[], rpcUrl: string,
  options: { timeoutMs?: number } = {},
): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  transaction.recentBlockhash = blockhash;
  if (!transaction.feePayer) transaction.feePayer = signers[0].publicKey;
  transaction.sign(...signers);
  const signature: string = await connection.sendRawTransaction(transaction.serialize(), {
    skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3,
  });
  await waitForSignature(rpcUrl, signature, { lastValidBlockHeight, timeoutMs: options.timeoutMs });
  return signature;
}
