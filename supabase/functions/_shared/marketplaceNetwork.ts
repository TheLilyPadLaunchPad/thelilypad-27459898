/** Network rules for Solana secondary sales. Devnet listings exist only for admin testing. */
export type ListingNetwork = "mainnet" | "devnet";

export function listingNetwork(value: unknown): ListingNetwork {
  return value === "devnet" ? "devnet" : "mainnet";
}

/** The network a listing was created on decides where payment and delivery happen. */
export function solanaRpcUrl(network: ListingNetwork, heliusKey?: string | null): string {
  if (network === "devnet") {
    return heliusKey ? `https://devnet.helius-rpc.com/?api-key=${heliusKey}` : "https://api.devnet.solana.com";
  }
  return heliusKey ? `https://mainnet.helius-rpc.com/?api-key=${heliusKey}` : "https://api.mainnet-beta.solana.com";
}

/** Only verified admins may quote or settle a test-network listing. */
export function assertNetworkAccess(network: ListingNetwork, isAdmin: boolean): void {
  if (network !== "mainnet" && !isAdmin) {
    throw Object.assign(new Error("Test network listings are limited to admins"), { status: 403 });
  }
}

/** Test sales get their own status so they never count in real sales totals. */
export function soldStatus(network: ListingNetwork): "sold" | "test_sold" {
  return network === "devnet" ? "test_sold" : "sold";
}
