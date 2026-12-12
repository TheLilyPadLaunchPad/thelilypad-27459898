import { test } from "node:test";
import assert from "node:assert/strict";
import { requestSplTokenAccounts } from "./splTokenRequest";
import { fetchSplTokenAccounts, splTokenEndpoints } from "../../supabase/functions/helius-proxy/splTokens";

test("signed-out and guest wallets never spend provider quota", async () => {
  for (const session of [null, { access_token: "synthetic", user: { is_anonymous: true } }]) {
    let calls = 0;
    const client = { auth: { getSession: async () => ({ data: { session } }) }, functions: { invoke: async () => { calls++; return { data: { accounts: [] }, error: null }; } } };
    await assert.rejects(requestSplTokenAccounts(client, "owner", "mainnet"), /Sign in and approve/);
    assert.equal(calls, 0);
  }
});

test("signed-in balances use authenticated proxy with exact owner and network", async () => {
  const client = {
    auth: { getSession: async () => ({ data: { session: { access_token: "synthetic", user: {} } } }) },
    functions: { invoke: async (name: string, options: unknown) => {
      assert.equal(name, "helius-proxy?action=spl-tokens");
      assert.deepEqual(options, { body: { owner: "owner", network: "devnet" }, headers: { Authorization: "Bearer synthetic" } });
      return { data: { accounts: [] }, error: null };
    } },
  };
  assert.deepEqual(await requestSplTokenAccounts(client, "owner", "devnet"), []);
});

test("forbidden lookup explains approval and never falls back to a browser RPC", async () => {
  let calls = 0;
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: "synthetic", user: {} } } }) }, functions: { invoke: async () => { calls++; return { data: null, error: { context: { status: 403 } } }; } } };
  await assert.rejects(requestSplTokenAccounts(client, "owner", "mainnet"), /Approve your wallet link/);
  assert.equal(calls, 1);
});

test("provider rejection tries public server fallback and retains network", async () => {
  const endpoints: string[] = [];
  const request: typeof fetch = async (url, options) => {
    endpoints.push(String(url));
    const body = JSON.parse(String(options?.body));
    assert.equal(body.method, "getTokenAccountsByOwner");
    assert.equal(body.params[0], "owner");
    return endpoints.length === 1 ? new Response('{"error":{"message":"Access forbidden"}}', { status: 403 }) : Response.json({ result: { value: [{ example: true }] } });
  };
  assert.deepEqual(await fetchSplTokenAccounts("owner", "devnet", "synthetic", request), [{ example: true }]);
  assert.deepEqual(endpoints, ["https://devnet.helius-rpc.com/?api-key=synthetic", "https://api.devnet.solana.com"]);
  assert.deepEqual(splTokenEndpoints("testnet", "synthetic"), ["https://api.testnet.solana.com"]);
});

test("exhausted RPC failures return recoverable error without provider details", async () => {
  const request: typeof fetch = async () => Response.json({ error: { message: "Access forbidden" } });
  await assert.rejects(fetchSplTokenAccounts("owner", "mainnet", "synthetic", request), /temporarily unavailable/);
});