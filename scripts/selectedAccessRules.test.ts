import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// Applies the real migration to an isolated in-memory engine; never touches live data.
const database = new PGlite();
const extraTables = `
CREATE TABLE public.banned_users(id uuid DEFAULT gen_random_uuid(),user_id uuid,banned_by uuid,reason text,expires_at timestamptz);
CREATE TABLE public.admin_audit_logs(admin_id uuid,target_user_id uuid,action text,source text,reason text);
CREATE TABLE public.buyback_program_collections(id uuid DEFAULT gen_random_uuid(),collection_id uuid,added_by uuid,is_active boolean DEFAULT true);
CREATE TABLE public.clips(id uuid,user_id uuid);
CREATE TABLE public.clip_comments(id uuid,clip_id uuid,user_id uuid);
CREATE TABLE public.comment_reports(id uuid DEFAULT gen_random_uuid(),comment_id uuid,reporter_id uuid,status text DEFAULT 'pending');
CREATE TABLE public.shop_items(id uuid DEFAULT gen_random_uuid(),creator_id uuid,name text,collection_address text,tree_address text,mint_authority text);
GRANT ALL ON public.banned_users,public.buyback_program_collections,public.comment_reports,public.shop_items,public.clips,public.clip_comments,public.collections TO authenticated, service_role;
ALTER TABLE public.banned_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyback_program_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view banned users" ON public.banned_users FOR SELECT USING (public.has_role(auth.uid(),'admin'));
`;
before(async () => {
  await database.exec(
    readFileSync(new URL('fixtures/securitySchema.sql', import.meta.url), 'utf8')
    + extraTables
    + readFileSync(new URL('../drizzle/migrations/0023_selected_moderation_buyback_pack_privacy_security.sql', import.meta.url), 'utf8'),
  );
});
after(async () => { await database.close(); });

async function databaseCheck(sql: string) {
  await database.exec('BEGIN;');
  try { await database.exec(sql); }
  finally { await database.exec('ROLLBACK;'); }
}
const asUser = (name: string) =>
  `PERFORM set_config('request.jwt.claims',json_build_object('sub',${name},'role','authenticated')::text,true); SET LOCAL ROLE authenticated;`;

test('an admin cannot lift their own ban but can lift someone else\'s', () => databaseCheck(`
DO $$ DECLARE admin uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); n int; denied boolean:=false; BEGIN
  INSERT INTO public.user_roles VALUES(admin,'admin');
  INSERT INTO public.banned_users(user_id) VALUES(admin),(other);
  ${asUser('admin')}
  DELETE FROM public.banned_users WHERE user_id=admin; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=0;
  UPDATE public.banned_users SET expires_at='2000-01-01' WHERE user_id=admin; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=0;
  BEGIN PERFORM public.admin_unban_user(admin); EXCEPTION WHEN OTHERS THEN denied:=true; END;
  ASSERT denied;
  DELETE FROM public.banned_users WHERE user_id=other; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=1;
END $$;`));

test('an admin cannot enrol their own collection in the buyback program', () => databaseCheck(`
DO $$ DECLARE admin uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); theirs uuid:=gen_random_uuid(); denied boolean:=false; BEGIN
  INSERT INTO public.user_roles VALUES(admin,'admin');
  INSERT INTO public.collections(id,creator_id) VALUES(own,admin),(theirs,gen_random_uuid());
  ${asUser('admin')}
  INSERT INTO public.buyback_program_collections(collection_id,added_by) VALUES(theirs,admin);
  BEGIN INSERT INTO public.buyback_program_collections(collection_id,added_by) VALUES(own,admin);
  EXCEPTION WHEN OTHERS THEN denied:=true; END;
  ASSERT denied;
END $$;`));

test('only independent staff can decide a comment report', () => databaseCheck(`
DO $$ DECLARE owner uuid:=gen_random_uuid(); moderator uuid:=gen_random_uuid(); clip uuid:=gen_random_uuid();
  comment uuid:=gen_random_uuid(); own_comment uuid:=gen_random_uuid(); n int; BEGIN
  INSERT INTO public.user_roles VALUES(moderator,'moderator');
  INSERT INTO public.clips VALUES(clip,owner);
  INSERT INTO public.clip_comments VALUES(comment,clip,gen_random_uuid()),(own_comment,clip,moderator);
  INSERT INTO public.comment_reports(comment_id,reporter_id) VALUES(comment,gen_random_uuid()),(own_comment,gen_random_uuid());
  ${asUser('owner')}
  UPDATE public.comment_reports SET status='dismissed'; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=0;
  RESET ROLE;
  ${asUser('moderator')}
  UPDATE public.comment_reports SET status='dismissed'; GET DIAGNOSTICS n=ROW_COUNT; ASSERT n=1;
  ASSERT (SELECT status FROM public.comment_reports WHERE comment_id=own_comment)='pending';
END $$;`));

test('a creator cannot point a pack at a mint target; the server can', () => databaseCheck(`
DO $$ DECLARE creator uuid:=gen_random_uuid(); item public.shop_items; BEGIN
  PERFORM set_config('request.jwt.claims',json_build_object('sub',creator,'role','authenticated')::text,true);
  INSERT INTO public.shop_items(creator_id,name,collection_address,tree_address,mint_authority)
    VALUES(creator,'Pack','PlatformCollection','PlatformTree','PlatformKey') RETURNING * INTO item;
  ASSERT item.collection_address IS NULL AND item.tree_address IS NULL AND item.mint_authority IS NULL;
  UPDATE public.shop_items SET collection_address='PlatformCollection',mint_authority='PlatformKey',name='Renamed'
    WHERE id=item.id RETURNING * INTO item;
  ASSERT item.collection_address IS NULL AND item.mint_authority IS NULL AND item.name='Renamed';
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  UPDATE public.shop_items SET collection_address='Deployed',tree_address='Tree',mint_authority='PlatformKey'
    WHERE id=item.id RETURNING * INTO item;
  ASSERT item.collection_address='Deployed' AND item.mint_authority='PlatformKey';
END $$;`));

test('private collectors are left out of the supporter list for visitors', () => databaseCheck(`
DO $$ DECLARE hidden uuid; shown uuid; col uuid:=gen_random_uuid(); n int; BEGIN
  INSERT INTO auth.users DEFAULT VALUES RETURNING id INTO hidden;
  INSERT INTO auth.users DEFAULT VALUES RETURNING id INTO shown;
  INSERT INTO public.user_profiles(user_id,wallet_address,display_name,is_private)
    VALUES(hidden,'HiddenWallet','Hidden',true),(shown,'ShownWallet','Shown',false);
  INSERT INTO public.minted_nfts(id,owner_id,owner_address,collection_id)
    VALUES(gen_random_uuid(),hidden,'HiddenWallet',col),(gen_random_uuid(),shown,'ShownWallet',col),
          (gen_random_uuid(),NULL,'HiddenWallet',col);
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
  SELECT count(*) INTO n FROM public.get_collection_supporters(col); ASSERT n=1;
  ASSERT (SELECT wallet_address FROM public.get_collection_supporters(col))='ShownWallet';
  PERFORM set_config('request.jwt.claims',json_build_object('sub',hidden,'role','authenticated')::text,true);
  SELECT count(*) INTO n FROM public.get_collection_supporters(col); ASSERT n=3;
END $$;`));
