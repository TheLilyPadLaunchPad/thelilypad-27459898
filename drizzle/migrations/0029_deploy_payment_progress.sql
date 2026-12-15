ALTER TABLE public.deploy_payments ADD COLUMN IF NOT EXISTS deploy_result jsonb;
CREATE INDEX IF NOT EXISTS deploy_payments_collection_id_idx ON public.deploy_payments (collection_id);