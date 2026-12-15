/** Domain-restricted Helius keys need the approved site origin on server requests. */
export function marketplaceRpcHeaders(endpoint: string): Record<string, string> {
  return new URL(endpoint).hostname.endsWith(".helius-rpc.com")
    ? { Origin: "https://th3lilypad.com" }
    : {};
}