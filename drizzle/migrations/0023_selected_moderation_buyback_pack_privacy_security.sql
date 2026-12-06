-- 1. Admins cannot lift or alter their own chat ban.
DROP POLICY IF EXISTS "Admins can unban users" ON public.banned_users;
DROP POLICY IF EXISTS "Admins can update bans" ON public.banned_users;
CREATE POLICY "Admins can unban other users" ON public.banned_users
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) AND user_id <> auth.uid());
CREATE POLICY "Admins can update bans on other users" ON public.banned_users
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) AND user_id <> auth.uid())
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) AND user_id <> auth.uid());

CREATE OR REPLACE FUNCTION public.admin_unban_user(target_user_id uuid, reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF target_user_id IS NULL OR target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Another admin must lift your own ban';
  END IF;

  DELETE FROM public.banned_users WHERE user_id = target_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, target_user_id, action, source, reason)
  VALUES (auth.uid(), target_user_id, 'UNBAN', 'admin_action', reason);
END;
$function$;

-- 2. Admins cannot enrol their own collection in the buyback program.
DROP POLICY IF EXISTS "Admins can manage buyback program" ON public.buyback_program_collections;
CREATE POLICY "Admins can manage buyback program" ON public.buyback_program_collections
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    AND NOT EXISTS (
      SELECT 1 FROM public.collections c
      WHERE c.id = buyback_program_collections.collection_id AND c.creator_id = auth.uid()
    )
  );

-- 3. Report outcomes are decided by staff who are not a party to the report.
DROP POLICY IF EXISTS "Clip owners can update reports on their clips" ON public.comment_reports;
CREATE POLICY "Staff can view all comment reports" ON public.comment_reports
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'moderator'::public.app_role));
CREATE POLICY "Independent staff can update comment reports" ON public.comment_reports
  FOR UPDATE TO authenticated
  USING (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'moderator'::public.app_role))
    AND NOT EXISTS (
      SELECT 1 FROM public.clip_comments cc JOIN public.clips c ON c.id = cc.clip_id
      WHERE cc.id = comment_reports.comment_id AND (c.user_id = auth.uid() OR cc.user_id = auth.uid())
    )
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'moderator'::public.app_role))
    AND NOT EXISTS (
      SELECT 1 FROM public.clip_comments cc JOIN public.clips c ON c.id = cc.clip_id
      WHERE cc.id = comment_reports.comment_id AND (c.user_id = auth.uid() OR cc.user_id = auth.uid())
    )
  );

-- 4. Pack mint targets are written only by the server-side pack deployment.
CREATE OR REPLACE FUNCTION public.protect_shop_item_mint_config()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() = 'service_role' OR (auth.uid() IS NULL AND auth.role() IS NULL) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.collection_address := NULL;
    NEW.tree_address := NULL;
    NEW.mint_authority := NULL;
  ELSE
    NEW.collection_address := OLD.collection_address;
    NEW.tree_address := OLD.tree_address;
    NEW.mint_authority := OLD.mint_authority;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS protect_shop_item_mint_config ON public.shop_items;
CREATE TRIGGER protect_shop_item_mint_config
  BEFORE INSERT OR UPDATE ON public.shop_items
  FOR EACH ROW EXECUTE FUNCTION public.protect_shop_item_mint_config();

-- 5. Private collectors are left out of public supporter lists.
CREATE OR REPLACE FUNCTION public.get_collection_supporters(collection_id uuid, limit_count integer DEFAULT 50)
 RETURNS TABLE(supporter_user_id uuid, wallet_address text, display_name text, avatar_url text, nfts_owned integer, total_spend_sol numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH owners AS (
    SELECT mn.owner_id AS uid, mn.owner_address AS addr, COUNT(*)::int AS nfts_owned
    FROM public.minted_nfts mn
    WHERE mn.collection_id = get_collection_supporters.collection_id
    GROUP BY mn.owner_id, mn.owner_address
  ),
  spend AS (
    SELECT l.buyer_id AS uid, COALESCE(SUM(l.price), 0)::numeric AS total_spend_sol
    FROM public.nft_listings l
    JOIN public.minted_nfts mn ON mn.id = l.nft_id
    WHERE mn.collection_id = get_collection_supporters.collection_id
      AND l.status = 'sold'
      AND l.buyer_id IS NOT NULL
    GROUP BY l.buyer_id
  ),
  combined AS (
    SELECT
      COALESCE(o.uid, s.uid) AS uid,
      o.addr,
      COALESCE(o.nfts_owned, 0) AS nfts_owned,
      COALESCE(s.total_spend_sol, 0) AS total_spend_sol
    FROM owners o
    FULL OUTER JOIN spend s ON s.uid = o.uid
  )
  SELECT
    c.uid AS supporter_user_id,
    COALESCE(p.wallet_address, c.addr) AS wallet_address,
    p.display_name,
    p.avatar_url,
    c.nfts_owned,
    c.total_spend_sol
  FROM combined c
  LEFT JOIN public.user_profiles p ON p.user_id = c.uid
  WHERE (c.uid IS NOT NULL OR c.addr IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1 FROM public.user_profiles pp
      WHERE (pp.user_id = c.uid OR pp.wallet_address = c.addr)
        AND COALESCE(pp.is_private, false)
        AND NOT COALESCE(auth.uid() = pp.user_id, false)
        AND NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
    )
  ORDER BY c.nfts_owned DESC, c.total_spend_sol DESC
  LIMIT GREATEST(1, LEAST(limit_count, 200));
END;
$function$;