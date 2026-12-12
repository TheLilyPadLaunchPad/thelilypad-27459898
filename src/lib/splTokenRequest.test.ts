import { test } from "node:test";
import assert from "node:assert/strict";
import { requestSplTokenAccounts, requestSolBalance } from "./splTokenRequest";
import { fetchSplTokenAccounts, fetchSolBalance, splTokenEndpoints } from "../../supabase/functions/helius-proxy/splTokens";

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
  assert.deepEqual(await fetchSplTokenAccounts("owner", "devnet", "synthetic", request), [{ example: true }, { example: true }]);
  assert.deepEqual(endpoints, ["https://devnet.helius-rpc.com/?api-key=synthetic", "https://api.devnet.solana.com", "https://devnet.helius-rpc.com/?api-key=synthetic"]);
  assert.deepEqual(splTokenEndpoints("testnet", "synthetic"), ["https://api.testnet.solana.com"]);
});

test("exhausted RPC failures return recoverable error without provider details", async () => {
  const request: typeof fetch = async () => Response.json({ error: { message: "Access forbidden" } });
  await assert.rejects(fetchSplTokenAccounts("owner", "mainnet", "synthetic", request), /temporarily unavailable/);
});

test("Testnet inventory includes legacy SPL and Token-2022 on Testnet only", async () => {
  const programs: string[] = [];
  const request: typeof fetch = async (url, options) => {
    assert.equal(String(url), 'https://api.testnet.solana.com');
    const body = JSON.parse(String(options?.body));
    programs.push(body.params[1].programId);
    return Response.json({ result: { value: [{ mint: body.params[1].programId }] } });
  };
  assert.equal((await fetchSplTokenAccounts('owner', 'testnet', 'synthetic', request)).length, 2);
  assert.deepEqual(programs, ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']);
});

test("native Testnet SOL reads getBalance without a browser Origin", async () => {
  const request: typeof fetch = async (url, options) => {
    assert.equal(String(url), 'https://api.testnet.solana.com');
    assert.equal(new Headers(options?.headers).has('Origin'), false);
    assert.deepEqual(JSON.parse(String(options?.body)).params, ['owner', { commitment: 'confirmed' }]);
    assert.equal(JSON.parse(String(options?.body)).method, 'getBalance');
    return Response.json({ result: { value: 2_000_000_000 } });
  };
  assert.equal(await fetchSolBalance('owner', 'testnet', 'synthetic', request), 2_000_000_000);
});

test("native SOL uses the signed-in proxy and formats actual lamports", async () => {
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: 'synthetic', user: {} } } }) }, functions: { invoke: async (name: string, options: { body: { network: string } }) => {
    assert.equal(name, 'helius-proxy?action=sol-balance');
    assert.equal(options.body.network, 'testnet');
    return { data: { lamports: 2_000_000_000 }, error: null };
  } } };
  assert.equal(await requestSolBalance(client, 'owner', 'testnet'), '2.0000');
});