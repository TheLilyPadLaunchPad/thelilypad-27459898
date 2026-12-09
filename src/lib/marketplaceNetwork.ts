/** Wallet-side network rules for Solana marketplace listings. */
export type ListingNetwork = "mainnet" | "devnet";

const LABEL: Record<string, string> = { mainnet: "Solana Mainnet", devnet: "Solana Devnet", testnet: "Solana Testnet" };

/** The network a new Solana listing is recorded on; marketplace testing runs on Devnet only. */
export function listingNetworkForWallet(walletNetwork: string | null | undefined): ListingNetwork {
  if (!walletNetwork || walletNetwork === "mainnet") return "mainnet";
  if (walletNetwork === "devnet") return "devnet";
  throw new Error("Marketplace testing runs on Solana Devnet. Switch your wallet to Devnet or Mainnet.");
}

/** Returns a message when the wallet is on a different network than the listing, else null. */
export function networkMismatch(listing: string | null | undefined, walletNetwork: string | null | undefined): string | null {
  const want = listing === "devnet" ? "devnet" : "mainnet";
  const have = walletNetwork || "mainnet";
  if (want === have) return null;
  return `This listing is on ${LABEL[want]}, but your wallet is on ${LABEL[have] ?? have}. Switch networks before paying.`;
}
