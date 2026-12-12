import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// Applies the real migration to an isolated in-memory engine; never touches live data.
const database = new PGlite();
before(async () => {
  await database.exec(
    readFileSync(new URL('fixtures/securitySchema.sql', import.meta.url), 'utf8')
    + `ALTER TABLE public.user_profiles ADD COLUMN auth_user_id uuid;
       ALTER TABLE public.user_profiles ADD CONSTRAINT user_profiles_wallet_key UNIQUE (wallet_address);
       GRANT ALL ON public.user_profiles TO authenticated, service_role;`
    + readFileSync(new URL('../drizzle/migrations/0027_profile_wallet_requires_proof.sql', import.meta.url), 'utf8'),
  );
});
after(async () => { await database.close(); });

async function databaseCheck(sql: string) {
  await database.exec('BEGIN;');
  try { await database.exec(sql); }
  finally { await database.exec('ROLLBACK;'); }
}
const as = (name: string, role: string) =>
  `PERFORM set_config('request.jwt.claims',json_build_object('sub',${name},'role','${role}')::text,true); SET LOCAL ROLE ${role};`;
const newUser = `INSERT INTO auth.users DEFAULT VALUES RETURNING id INTO me;`;

test('a member cannot create a profile for a wallet they have not proven', () => databaseCheck(`
DO $$ DECLARE me uuid; denied boolean:=false; BEGIN
  ${newUser}
  ${as('me', 'authenticated')}
  BEGIN INSERT INTO public.user_profiles(user_id,wallet_address) VALUES(me,'VictimWallet');
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'an unproven wallet must be refused';
END $$;`));

test('a member cannot change the wallet or account pointer on their profile', () => databaseCheck(`
DO $$ DECLARE me uuid; denied boolean:=false; BEGIN
  ${newUser}
  INSERT INTO public.user_profiles(user_id,wallet_address) VALUES(me,'ProvenWallet');
  ${as('me', 'authenticated')}
  BEGIN UPDATE public.user_profiles SET wallet_address='VictimWallet' WHERE user_id=me;
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'a wallet change must be refused';
  denied:=false;
  BEGIN UPDATE public.user_profiles SET auth_user_id=gen_random_uuid() WHERE user_id=me;
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'an account pointer change must be refused';
END $$;`));

test('a member can still edit and re-save their own profile for the proven wallet', () => databaseCheck(`
DO $$ DECLARE me uuid; saved text; BEGIN
  ${newUser}
  INSERT INTO public.user_profiles(user_id,wallet_address) VALUES(me,'ProvenWallet');
  ${as('me', 'authenticated')}
  UPDATE public.user_profiles SET display_name='Frog' WHERE user_id=me;
  INSERT INTO public.user_profiles(user_id,wallet_address,display_name) VALUES(me,'ProvenWallet','Toad')
    ON CONFLICT (wallet_address) DO UPDATE SET display_name=EXCLUDED.display_name;
  SELECT display_name INTO saved FROM public.user_profiles WHERE user_id=me;
  ASSERT saved='Toad', 'saving the same wallet must keep working';
END $$;`));

test('the signature-verified link step can set a wallet', () => databaseCheck(`
DO $$ DECLARE me uuid; BEGIN
  ${newUser}
  ${as('NULL::uuid', 'service_role')}
  INSERT INTO public.user_profiles(user_id,wallet_address) VALUES(me,'SignedWallet');
  UPDATE public.user_profiles SET user_id=me WHERE wallet_address='SignedWallet';
END $$;`));
