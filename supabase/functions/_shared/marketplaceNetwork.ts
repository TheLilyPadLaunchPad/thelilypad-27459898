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

/** Smallest balance the delivery wallet needs to pay the network fee for handing over an NFT. */
export const MIN_DELIVERY_LAMPORTS = 1_000_000n;

/**
 * The marketplace wallet pays the network fee when it sends the NFT to the buyer.
 * Returns a message when it cannot, so a buyer is stopped before paying.
 */
export function deliveryFundingError(network: ListingNetwork, lamports: bigint, wallet: string): string | null {
  if (lamports >= MIN_DELIVERY_LAMPORTS) return null;
  return network === "devnet"
    ? `The marketplace delivery wallet has no test SOL on Devnet, so it can't send the NFT. Send a little Devnet SOL to ${wallet} and try again.`
    : "Purchases are paused for a moment while the marketplace is topped up. Please try again shortly.";
}
