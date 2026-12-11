import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { assertNetworkAccess, deliveryFundingError, listingNetwork, solanaRpcUrl, soldStatus } from '../supabase/functions/_shared/marketplaceNetwork';
import { listingNetworkForWallet, networkMismatch } from '../src/lib/marketplaceNetwork';

test('a devnet listing is checked and delivered on devnet, everything else on mainnet', () => {
  assert.equal(solanaRpcUrl('devnet'), 'https://api.devnet.solana.com');
  assert.equal(solanaRpcUrl('devnet', 'k'), 'https://devnet.helius-rpc.com/?api-key=k');
  assert.equal(solanaRpcUrl('mainnet', 'k'), 'https://mainnet.helius-rpc.com/?api-key=k');
  assert.equal(listingNetwork('devnet'), 'devnet');
  assert.equal(listingNetwork('anything-else'), 'mainnet');
  assert.equal(listingNetwork(undefined), 'mainnet');
});

test('only admins can buy a devnet listing', () => {
  assert.throws(() => assertNetworkAccess('devnet', false), (e: any) => e.status === 403);
  assert.doesNotThrow(() => assertNetworkAccess('devnet', true));
  assert.doesNotThrow(() => assertNetworkAccess('mainnet', false));
});

test('devnet sales never count as real sales', () => {
  assert.equal(soldStatus('devnet'), 'test_sold');
  assert.equal(soldStatus('mainnet'), 'sold');
});

test('a buyer is stopped before paying when the delivery wallet cannot cover the hand-over fee', () => {
  assert.equal(deliveryFundingError('devnet', 5_000_000n, 'Wallet1'), null);
  assert.equal(deliveryFundingError('mainnet', 1_000_000n, 'Wallet1'), null);
  assert.match(deliveryFundingError('devnet', 0n, 'Wallet1') ?? '', /Devnet SOL to Wallet1/);
  const live = deliveryFundingError('mainnet', 0n, 'Wallet1') ?? '';
  assert.match(live, /paused/);
  assert.ok(!live.includes('Wallet1'));
});

test('the wallet must be on the listing network before paying', () => {
  assert.equal(networkMismatch('devnet', 'devnet'), null);
  assert.equal(networkMismatch('mainnet', 'mainnet'), null);
  assert.equal(networkMismatch(undefined, null), null);
  assert.match(networkMismatch('devnet', 'mainnet') ?? '', /Solana Devnet/);
  assert.match(networkMismatch('mainnet', 'devnet') ?? '', /Solana Mainnet/);
});

test('new listings record the wallet network; Solana testnet is not a marketplace network', () => {
  assert.equal(listingNetworkForWallet('devnet'), 'devnet');
  assert.equal(listingNetworkForWallet('mainnet'), 'mainnet');
  assert.equal(listingNetworkForWallet(null), 'mainnet');
  assert.throws(() => listingNetworkForWallet('testnet'));
});

// Applies the real migration to an isolated in-memory engine; never touches live data.
const database = new PGlite();
before(async () => {
  await database.exec(
    readFileSync(new URL('fixtures/securitySchema.sql', import.meta.url), 'utf8')
    + `ALTER TABLE public.nft_listings ADD COLUMN seller_id uuid;
       GRANT ALL ON public.nft_listings TO authenticated, anon, service_role;
       ALTER TABLE public.nft_listings ENABLE ROW LEVEL SECURITY;
       CREATE POLICY "Sellers can create listings" ON public.nft_listings FOR INSERT WITH CHECK (auth.uid() = seller_id);
       CREATE POLICY "Sellers can update their own listings" ON public.nft_listings FOR UPDATE USING (auth.uid() = seller_id);
       CREATE POLICY "Sellers can view their own listings" ON public.nft_listings FOR SELECT USING (auth.uid() = seller_id);`
    + readFileSync(new URL('../drizzle/migrations/0024_marketplace_listing_network.sql', import.meta.url), 'utf8'),
  );
});
after(async () => { await database.close(); });
async function databaseCheck(sql: string) {
  await database.exec('BEGIN;');
  try { await database.exec(sql); } finally { await database.exec('ROLLBACK;'); }
}
const asUser = (name: string) =>
  `PERFORM set_config('request.jwt.claims',json_build_object('sub',${name},'role','authenticated')::text,true); SET LOCAL ROLE authenticated;`;

test('only an admin can create a devnet listing, and its network cannot be changed', () => databaseCheck(`
DO $$ DECLARE admin uuid:=gen_random_uuid(); member uuid:=gen_random_uuid(); lid uuid:=gen_random_uuid(); denied boolean:=false; net text; BEGIN
  INSERT INTO public.user_roles VALUES(admin,'admin');
  ${asUser('member')}
  BEGIN INSERT INTO public.nft_listings(id,seller_id,status,network) VALUES(gen_random_uuid(),member,'active','devnet');
  EXCEPTION WHEN OTHERS THEN denied:=true; END;
  ASSERT denied;
  INSERT INTO public.nft_listings(id,seller_id,status) VALUES(gen_random_uuid(),member,'active');
  RESET ROLE;
  ${asUser('admin')}
  INSERT INTO public.nft_listings(id,seller_id,status,network) VALUES(lid,admin,'active','devnet');
  UPDATE public.nft_listings SET network='mainnet' WHERE id=lid;
  SELECT network INTO net FROM public.nft_listings WHERE id=lid; ASSERT net='devnet';
END $$;`));

test('visitors and members see active mainnet listings but never devnet ones', () => databaseCheck(`
DO $$ DECLARE admin uuid:=gen_random_uuid(); member uuid:=gen_random_uuid(); n int; BEGIN
  INSERT INTO public.nft_listings(id,seller_id,status,network) VALUES(gen_random_uuid(),admin,'active','devnet'),(gen_random_uuid(),admin,'active','mainnet');
  ${asUser('member')}
  SELECT count(*) INTO n FROM public.nft_listings; ASSERT n=1;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims','',true); SET LOCAL ROLE anon;
  SELECT count(*) INTO n FROM public.nft_listings; ASSERT n=1;
END $$;`));
