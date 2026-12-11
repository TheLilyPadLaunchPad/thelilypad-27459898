-- Server-only ledger of deploy fees already used, so one payment can never fund two deploys or be refunded after use.
CREATE TABLE public.deploy_payments (
  payment_signature text PRIMARY KEY,
  collection_id uuid REFERENCES public.collections(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  network text NOT NULL,
  lamports bigint NOT NULL,
  status text NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'consumed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deploy_payments_collection_id_idx ON public.deploy_payments (collection_id);
REVOKE ALL ON public.deploy_payments FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.deploy_payments TO service_role;
ALTER TABLE public.deploy_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages deploy payments" ON public.deploy_payments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Applicants can only file a new, undecided application; the decision belongs to reviewers.
DROP POLICY IF EXISTS "Applicants create own streamer application" ON public.streamer_applications;
CREATE POLICY "Applicants create own streamer application" ON public.streamer_applications
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND admin_notes IS NULL
  );