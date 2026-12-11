import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      throw new Error('Missing server configuration');
    }
    
    // Verify user is authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    const { data: userData, error: authError } = await supabaseAuth.auth.getClaims(token);
    if (authError || !userData?.claims?.sub || userData.claims.role !== 'authenticated') {
      return new Response(
        JSON.stringify({ error: 'Invalid or expired token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { streamer_user_id } = await req.json();

    if (!streamer_user_id) {
      return new Response(
        JSON.stringify({ error: 'Missing streamer_user_id parameter' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(streamer_user_id)) {
      return new Response(
        JSON.stringify({ error: 'Invalid streamer_user_id format' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Use service role to fetch wallet address (bypasses RLS)
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // A tip wallet is only handed out for streamers who have put a stream in
    // front of the public (live, scheduled or finished), to themselves, or to
    // an admin. Everyone else gets the same answer as "no tip wallet".
    const callerId = String(userData.claims.sub);
    if (callerId !== streamer_user_id) {
      const [{ data: publicStream }, { data: isAdmin }] = await Promise.all([
        supabase.from('streams').select('id').eq('user_id', streamer_user_id)
          .or('is_live.eq.true,scheduled_at.not.is.null,ended_at.not.is.null').limit(1),
        supabase.rpc('has_role', { _user_id: callerId, _role: 'admin' }),
      ]);
      if (!publicStream?.length && isAdmin !== true) {
        return new Response(
          JSON.stringify({ error: 'This streamer is not accepting tips yet' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    const { data: profile, error: profileError } = await supabase
      .from('streamer_profiles')
      .select('sol_wallet_address, display_name')
      .eq('user_id', streamer_user_id)
      .maybeSingle();

    if (profileError) {
      console.error('Error fetching profile:', profileError);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch streamer profile' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!profile) {
      return new Response(
        JSON.stringify({ error: 'This streamer is not accepting tips yet' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Only the streamer's public tipping wallet is ever returned; the private
    // payout wallet stays owner-only and is never read here.
    const walletAddress = profile.sol_wallet_address;

    if (!walletAddress) {
      return new Response(
        JSON.stringify({ error: 'This streamer is not accepting tips yet' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ 
        wallet_address: walletAddress,
        display_name: profile.display_name 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in get-streamer-wallet:', errorMessage);
    return new Response(
      JSON.stringify({ error: 'Unable to load the streamer wallet' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
