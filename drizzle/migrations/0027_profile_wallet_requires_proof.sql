CREATE OR REPLACE FUNCTION public.protect_profile_wallet()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only requests made as a member or visitor are restricted; the signature-verified
  -- link-wallet function (service role) and database maintenance pass through.
  IF COALESCE(auth.role(), '') NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- A save written as "insert or update" reaches here first; let it continue to the
    -- update only when the caller already holds the profile for this exact wallet.
    IF EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.wallet_address = NEW.wallet_address AND p.user_id = auth.uid()
    ) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'wallet_proof_required'
      USING ERRCODE = '42501', HINT = 'Approve the wallet link to save this wallet on your profile.';
  END IF;

  IF NEW.wallet_address IS DISTINCT FROM OLD.wallet_address
     OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
    RAISE EXCEPTION 'wallet_proof_required'
      USING ERRCODE = '42501', HINT = 'Approve the wallet link to change the wallet on your profile.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_wallet() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_profile_wallet_trg ON public.user_profiles;
CREATE TRIGGER protect_profile_wallet_trg
  BEFORE INSERT OR UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_wallet();