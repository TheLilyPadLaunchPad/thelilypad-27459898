/** Irys performs balance, fee, signing and confirmation reads in the browser. */
export function resolveUploadRpc(network: 'mainnet' | 'devnet' | 'testnet', selected: string): string {
  // The official mainnet endpoint rejects browser Origins. Do not reuse it
  // just because a health check (getHealth) succeeds.
  if (network === 'mainnet' && new URL(selected).hostname === 'api.mainnet-beta.solana.com') {
    return 'https://solana-rpc.publicnode.com';
  }
  return selected;
}