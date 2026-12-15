// Shared Solana RPC policy for server functions. No runtime-specific imports so
// the project's tests can load this file.

export type SolanaNetwork = "mainnet" | "devnet";

const APPROVED_ORIGIN = "https://th3lilypad.com";
const PUBLIC_RPC: Record<SolanaNetwork, string> = {
  mainnet: "https://api.mainnet-beta.solana.com",
  devnet: "https://api.devnet.solana.com",
};

/** Domain-restricted Helius keys need the approved site origin on server requests. */
export function solanaRpcHeaders(endpoint: string): Record<string, string> {
  return new URL(endpoint).hostname.endsWith(".helius-rpc.com") ? { Origin: APPROVED_ORIGIN } : {};
}

/** Preferred provider first, then the public endpoint for the same network. */
export function solanaRpcEndpoints(network: SolanaNetwork, heliusKey?: string | null): string[] {
  const fallback = PUBLIC_RPC[network];
  if (!heliusKey) return [fallback];
  const host = network === "mainnet" ? "mainnet" : "devnet";
  return [`https://${host}.helius-rpc.com/?api-key=${heliusKey}`, fallback];
}

/** The provider did not answer; says nothing about the transaction or account asked about. */
export class RpcUnavailableError extends Error {
  status?: number;
  constructor(status?: number) {
    super(status ? `Solana network lookup failed (HTTP ${status})` : "Solana network lookup failed");
    this.name = "RpcUnavailableError";
    this.status = status;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * One JSON-RPC call against the first endpoint that answers. Returns the parsed
 * body ({ result } or { error }) and the endpoint that served it. A refused or
 * non-JSON reply moves on to the next endpoint and never reaches a JSON parser
 * unguarded. Error messages never contain the endpoint, which holds the API key.
 */
export async function solanaRpcCall(
  endpoints: string[],
  method: string,
  params: unknown[],
  fetchImpl: FetchLike = fetch,
  // deno-lint-ignore no-explicit-any
): Promise<{ body: any; endpoint: string }> {
  let lastStatus: number | undefined;
  for (const endpoint of endpoints) {
    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...solanaRpcHeaders(endpoint) },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const text = await res.text();
      if (!res.ok) {
        lastStatus = res.status;
        continue;
      }
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        lastStatus = res.status;
        continue;
      }
      if (body && typeof body === "object") return { body, endpoint };
    } catch {
      // Network failure: try the next endpoint.
    }
  }
  throw new RpcUnavailableError(lastStatus);
}

/** First endpoint that answers a cheap health read; later calls in the request use it. */
export async function pickSolanaRpc(endpoints: string[], fetchImpl: FetchLike = fetch): Promise<string> {
  const { endpoint } = await solanaRpcCall(endpoints, "getLatestBlockhash", [{ commitment: "confirmed" }], fetchImpl);
  return endpoint;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Looks a payment up, allowing for the short delay before a just-confirmed
 * transaction is readable. Returns null only when the network answered and
 * still has no record of it.
 */
export async function findTransaction(
  endpoints: string[],
  signature: string,
  options: { attempts?: number; delayMs?: number; fetchImpl?: FetchLike } = {},
  // deno-lint-ignore no-explicit-any
): Promise<any | null> {
  const attempts = options.attempts ?? 4;
  for (let i = 0; i < attempts; i++) {
    const { body } = await solanaRpcCall(
      endpoints,
      "getTransaction",
      [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
      options.fetchImpl,
    );
    if (body?.error) throw new RpcUnavailableError();
    if (body?.result) return body.result;
    if (i < attempts - 1) await wait(options.delayMs ?? 1500);
  }
  return null;
}
