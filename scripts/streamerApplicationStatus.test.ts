import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// Applies the real migration to an isolated in-memory engine; never touches live data.
const database = new PGlite();
before(async () => {
  await database.exec(
    readFileSync(new URL('fixtures/securitySchema.sql', import.meta.url), 'utf8')
    + `ALTER TABLE public.collections ADD PRIMARY KEY (id);
       CREATE TABLE public.streamer_applications(id uuid DEFAULT gen_random_uuid(), user_id uuid, status text DEFAULT 'pending', admin_notes text, reviewed_by uuid, reviewed_at timestamptz);
       GRANT ALL ON public.streamer_applications TO authenticated, service_role;
       ALTER TABLE public.streamer_applications ENABLE ROW LEVEL SECURITY;`
    + readFileSync(new URL('../drizzle/migrations/0025_deploy_payment_ledger_and_streamer_application_status.sql', import.meta.url), 'utf8'),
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

test('an applicant can file a pending application but cannot approve themselves', () => databaseCheck(`
DO $$ DECLARE me uuid:=gen_random_uuid(); denied boolean:=false; BEGIN
  ${asUser('me')}
  INSERT INTO public.streamer_applications(user_id) VALUES(me);
  BEGIN INSERT INTO public.streamer_applications(user_id,status) VALUES(me,'approved');
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'self-approval must be refused';
  denied:=false;
  BEGIN INSERT INTO public.streamer_applications(user_id,reviewed_by,reviewed_at) VALUES(me,me,now());
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'self-review must be refused';
END $$;`));

test('members cannot read or write the deploy fee ledger', () => databaseCheck(`
DO $$ DECLARE me uuid:=gen_random_uuid(); denied boolean:=false; BEGIN
  ${asUser('me')}
  BEGIN INSERT INTO public.deploy_payments(payment_signature,user_id,network,lamports) VALUES('sig',me,'mainnet',1);
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'ledger writes must be refused';
  denied:=false;
  BEGIN PERFORM 1 FROM public.deploy_payments;
  EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  ASSERT denied, 'ledger reads must be refused';
END $$;`));
