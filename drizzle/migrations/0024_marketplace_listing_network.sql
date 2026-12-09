ALTER TABLE public.nft_listings ADD COLUMN IF NOT EXISTS network text NOT NULL DEFAULT 'mainnet';
ALTER TABLE public.nft_listings DROP CONSTRAINT IF EXISTS nft_listings_network_check;
ALTER TABLE public.nft_listings ADD CONSTRAINT nft_listings_network_check CHECK (network IN ('mainnet', 'devnet'));

-- Test-network listings are admin-only, and a listing never changes network.
CREATE OR REPLACE FUNCTION public.protect_nft_listing_network()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() = 'service_role' OR (auth.uid() IS NULL AND auth.role() IS NULL) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.network := OLD.network;
    RETURN NEW;
  END IF;
  IF NEW.network <> 'mainnet' AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Test network listings are limited to admins' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS protect_nft_listing_network ON public.nft_listings;
CREATE TRIGGER protect_nft_listing_network
  BEFORE INSERT OR UPDATE ON public.nft_listings
  FOR EACH ROW EXECUTE FUNCTION public.protect_nft_listing_network();

-- The public only ever sees real (mainnet) listings.
DROP POLICY IF EXISTS "Anyone can view active listings" ON public.nft_listings;
CREATE POLICY "Anyone can view active listings" ON public.nft_listings
  FOR SELECT USING (status = 'active' AND network = 'mainnet');