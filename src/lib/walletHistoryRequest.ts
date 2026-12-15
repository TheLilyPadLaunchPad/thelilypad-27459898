export const HISTORY_LINK_MESSAGE = 'Approve this wallet link in Profile settings or the Wait Room to view its history.';
export const HISTORY_NETWORK_MESSAGE = 'Parsed history is available on Solana Mainnet only. Use the Solana explorer for Devnet or Testnet activity.';

interface HistoryClient {
  auth: { getSession(): Promise<{ data: { session: { access_token: string; user: { is_anonymous?: boolean } } | null } }> };
  rpc(name: 'get_my_profile'): PromiseLike<{ data: unknown; error: unknown }>;
}

export async function requestWalletHistory<T>(
  client: HistoryClient, address: string, network: string, proxyURL: string, apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<T[]> {
  if (network !== 'mainnet') throw new Error(HISTORY_NETWORK_MESSAGE);
  const { data: { session } } = await client.auth.getSession();
  if (!session || session.user.is_anonymous) throw new Error('Sign in with your email and approve your wallet link to view history.');
  const { data, error } = await client.rpc('get_my_profile');
  if (error) throw new Error('Could not check your wallet link. Try again shortly.');
  const profile = (Array.isArray(data) ? data[0] : data) as { wallet_address?: string } | null;
  if (profile?.wallet_address !== address) throw new Error(HISTORY_LINK_MESSAGE);
  const response = await fetcher(`${proxyURL}?action=address-history&address=${encodeURIComponent(address)}`, {
    headers: { apikey: apiKey, Authorization: `Bearer ${session.access_token}` },
  });
  if (response.status === 403) throw new Error(HISTORY_LINK_MESSAGE);
  if (response.status === 401) throw new Error('Sign in again to view wallet history.');
  if (!response.ok) throw new Error('Wallet history is temporarily unavailable. Try again shortly.');
  const result = await response.json();
  if (!Array.isArray(result)) throw new Error('Wallet history is temporarily unavailable. Try again shortly.');
  return result;
}