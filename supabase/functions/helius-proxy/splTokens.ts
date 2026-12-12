export type SplNetwork = "mainnet" | "devnet" | "testnet";

export function splTokenEndpoints(network: SplNetwork, key?: string): string[] {
  const cluster = network === "mainnet" ? "mainnet-beta" : network;
  return [
    ...(key && network !== "testnet" ? [`https://${network}.helius-rpc.com/?api-key=${key}`] : []),
    `https://api.${cluster}.solana.com`,
  ];
}

// Only a fixed, read-only RPC method reaches provider endpoints; callers never
// supply an RPC URL or a method. The entrypoint authenticates and checks ownership.
export async function fetchSplTokenAccounts(owner: string, network: SplNetwork, key?: string, request = fetch) {
  const accounts = [];
  for (const programId of ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]) {
    let found = false;
  for (const endpoint of splTokenEndpoints(network, key)) {
    try {
      const response = await request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(key && endpoint.includes("helius-rpc.com") ? { Origin: "https://th3lilypad.com" } : {}) },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          jsonrpc: "2.0", id: "lily", method: "getTokenAccountsByOwner",
          params: [owner, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }],
        }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && !data?.error && Array.isArray(data?.result?.value)) {
        accounts.push(...data.result.value);
        found = true;
        break;
      }
    } catch { /* Try the next endpoint without leaking provider details. */ }
  }
    if (!found) throw new Error("Token balances are temporarily unavailable. Try again shortly.");
  }
  return accounts;
}

export async function fetchSolBalance(owner: string, network: SplNetwork, key?: string, request = fetch): Promise<number> {
  for (const endpoint of splTokenEndpoints(network, key)) {
    try {
      const response = await request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(key && endpoint.includes("helius-rpc.com") ? { Origin: "https://th3lilypad.com" } : {}) },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ jsonrpc: "2.0", id: "lily", method: "getBalance", params: [owner, { commitment: "confirmed" }] }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && !data?.error && Number.isSafeInteger(data?.result?.value) && data.result.value >= 0) return data.result.value;
    } catch { /* Same-cluster retry; never expose provider details. */ }
  }
  throw new Error("Token balances are temporarily unavailable. Try again shortly.");
}