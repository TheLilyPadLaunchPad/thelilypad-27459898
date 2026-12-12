interface TokenAccount {
  account: { data: { parsed: { info: { mint: string; tokenAmount: { amount: string; decimals: number; uiAmount: number | null; uiAmountString?: string } } } } };
}

interface TokenClient {
  auth: { getSession(): Promise<{ data: { session: { access_token: string; user: { is_anonymous?: boolean } } | null } }> };
  functions: { invoke(name: string, options: { body: { owner: string; network: string }; headers: { Authorization: string } }): Promise<{
    data: { accounts?: TokenAccount[]; lamports?: number; error?: string } | null;
    error: { context?: { status?: number } } | null;
  }> };
}

export async function requestSolBalance(client: TokenClient, owner: string, network: string): Promise<string> {
  const { data: { session } } = await client.auth.getSession();
  if (!session || session.user.is_anonymous) throw new Error("Sign in and approve your wallet link to view balances.");
  const { data, error } = await client.functions.invoke("helius-proxy?action=sol-balance", {
    body: { owner, network }, headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error?.context?.status === 401) throw new Error("Sign in again to view balances.");
  if (error?.context?.status === 403) throw new Error("Approve your wallet link and check access to the selected network.");
  if (error || data?.error || typeof data?.lamports !== "number" || !Number.isSafeInteger(data.lamports) || data.lamports < 0) {
    throw new Error("Balance temporarily unavailable. Try again shortly.");
  }
  return (data.lamports / 1_000_000_000).toFixed(4);
}

export async function requestSplTokenAccounts(client: TokenClient, owner: string, network: string): Promise<TokenAccount[]> {
  const { data: { session } } = await client.auth.getSession();
  if (!session || session.user.is_anonymous) throw new Error("Sign in and approve your wallet link to view token balances.");
  const { data, error } = await client.functions.invoke("helius-proxy?action=spl-tokens", {
    body: { owner, network }, headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error?.context?.status === 401) throw new Error("Sign in again to view token balances.");
  if (error?.context?.status === 403) throw new Error("Approve your wallet link and check access to the selected network.");
  if (error || data?.error || !Array.isArray(data?.accounts)) throw new Error("Token balances are temporarily unavailable. Try again shortly.");
  return data.accounts;
}