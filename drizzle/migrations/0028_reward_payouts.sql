CREATE TABLE public.reward_payout_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network text NOT NULL CHECK (network IN ('mainnet','devnet')),
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  total_lamports bigint NOT NULL CHECK (total_lamports > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','paid','cancelled')),
  created_by uuid NOT NULL,
  approved_by uuid,
  payer_wallet text,
  tx_signature text UNIQUE,
  submitted_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reward_payout_batches_status_idx ON public.reward_payout_batches (status, created_at DESC);

CREATE TABLE public.reward_payout_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.reward_payout_batches(id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank >= 1),
  user_id uuid NOT NULL,
  wallet_address text NOT NULL,
  lamports bigint NOT NULL CHECK (lamports > 0),
  weighted_volume numeric NOT NULL DEFAULT 0,
  UNIQUE (batch_id, rank),
  UNIQUE (batch_id, wallet_address)
);
CREATE INDEX reward_payout_items_user_idx ON public.reward_payout_items (user_id);

GRANT SELECT ON public.reward_payout_batches, public.reward_payout_items TO authenticated;
GRANT ALL ON public.reward_payout_batches, public.reward_payout_items TO service_role;

ALTER TABLE public.reward_payout_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_payout_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view reward payout batches" ON public.reward_payout_batches
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can view reward payout items" ON public.reward_payout_items
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

-- Verified trading volume per account since a date, with the account's proven wallet.
CREATE OR REPLACE FUNCTION public.reward_leaderboard(p_since timestamptz, p_limit integer)
RETURNS TABLE (user_id uuid, weighted_volume numeric, trades bigint, wallet_address text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT v.user_id, v.weighted_volume, v.trades,
    (SELECT up.wallet_address FROM public.user_profiles up
      WHERE up.wallet_address IS NOT NULL
        AND (up.user_id::text = v.user_id::text OR up.auth_user_id::text = v.user_id::text)
      ORDER BY up.wallet_address LIMIT 1) AS wallet_address
  FROM (
    SELECT t.user_id, SUM(t.weighted_volume) AS weighted_volume, COUNT(*) AS trades
    FROM public.volume_tracking t
    WHERE t.user_id IS NOT NULL AND t.verified_at IS NOT NULL AND t.created_at >= p_since
    GROUP BY t.user_id
    HAVING SUM(t.weighted_volume) > 0
  ) v
  ORDER BY v.weighted_volume DESC, v.user_id
  LIMIT LEAST(GREATEST(p_limit, 1), 100)
$$;

-- Saves a payout round. A Mainnet round cannot promise more than the pool holds,
-- counting rounds that are still waiting or in flight.
CREATE OR REPLACE FUNCTION public.create_reward_payout_batch(
  p_network text, p_period_start timestamptz, p_period_end timestamptz, p_created_by uuid, p_items jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_total bigint;
  v_pool numeric;
  v_reserved bigint;
  v_id uuid;
BEGIN
  SELECT COALESCE(SUM((i->>'lamports')::bigint), 0) INTO v_total FROM jsonb_array_elements(p_items) i;
  IF v_total <= 0 THEN RAISE EXCEPTION 'reward_payout_empty'; END IF;

  IF p_network = 'mainnet' THEN
    SELECT pool_balance INTO v_pool FROM public.buyback_pool ORDER BY updated_at LIMIT 1 FOR UPDATE;
    SELECT COALESCE(SUM(total_lamports), 0) INTO v_reserved FROM public.reward_payout_batches
      WHERE network = 'mainnet' AND status IN ('pending','submitted');
    IF v_total + v_reserved > FLOOR(COALESCE(v_pool, 0) * 1000000000) THEN
      RAISE EXCEPTION 'reward_pool_exceeded';
    END IF;
  END IF;

  INSERT INTO public.reward_payout_batches (network, period_start, period_end, total_lamports, created_by)
    VALUES (p_network, p_period_start, p_period_end, v_total, p_created_by) RETURNING id INTO v_id;
  INSERT INTO public.reward_payout_items (batch_id, rank, user_id, wallet_address, lamports, weighted_volume)
    SELECT v_id, (i->>'rank')::int, (i->>'user_id')::uuid, i->>'wallet_address', (i->>'lamports')::bigint,
           COALESCE((i->>'weighted_volume')::numeric, 0)
    FROM jsonb_array_elements(p_items) i;
  RETURN v_id;
END;
$$;

-- Marks a sent round paid exactly once; only a Mainnet round lowers the pool figure.
CREATE OR REPLACE FUNCTION public.settle_reward_payout_batch(p_batch_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_batch public.reward_payout_batches;
BEGIN
  UPDATE public.reward_payout_batches SET status = 'paid', paid_at = now()
    WHERE id = p_batch_id AND status = 'submitted' RETURNING * INTO v_batch;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_batch.network = 'mainnet' THEN
    UPDATE public.buyback_pool
      SET pool_balance = GREATEST(pool_balance - v_batch.total_lamports::numeric / 1000000000, 0), updated_at = now();
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reward_leaderboard(timestamptz, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_reward_payout_batch(text, timestamptz, timestamptz, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_reward_payout_batch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reward_leaderboard(timestamptz, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_reward_payout_batch(text, timestamptz, timestamptz, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_reward_payout_batch(uuid) TO service_role;