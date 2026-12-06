import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Events are recorded only for signed-in members and capped per member, so one
// caller cannot inflate another creator's analytics. The cap counts only the
// caller's own events, and every accepted request gets the same reply, so the
// response reveals nothing about a clip's owner-only analytics.
const DAILY_LIMITS: Record<string, number> = { view: 1, share: 5, embed_copy: 5 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const done = () =>
  new Response(JSON.stringify({ success: true }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const { clip_id, event_type, platform } = body;

    // Validate required fields
    if (!clip_id || typeof clip_id !== 'string') {
      return new Response(
        JSON.stringify({ error: 'clip_id is required and must be a string' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!event_type || typeof event_type !== 'string') {
      return new Response(
        JSON.stringify({ error: 'event_type is required and must be a string' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate event_type is one of allowed values
    const allowedEventTypes = ['view', 'share', 'embed_copy'];
    if (!allowedEventTypes.includes(event_type)) {
      return new Response(
        JSON.stringify({ error: `event_type must be one of: ${allowedEventTypes.join(', ')}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate platform if provided
    if (platform !== undefined && platform !== null && typeof platform !== 'string') {
      return new Response(
        JSON.stringify({ error: 'platform must be a string if provided' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!UUID.test(clip_id)) {
      return new Response(
        JSON.stringify({ error: 'clip_id must be a valid id' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // A verified, non-guest member is required before anything is read or stored.
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : '';
    const { data: authData, error: authError } = token
      ? await supabase.auth.getUser(token)
      : { data: { user: null }, error: null };
    const viewer = authData?.user;
    if (authError || !viewer || viewer.is_anonymous) {
      return new Response(
        JSON.stringify({ error: 'Sign in to record clip activity' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const viewer_id = viewer.id;

    const { data: clip } = await supabase.from('clips').select('user_id').eq('id', clip_id).maybeSingle();
    // Unknown clips and the owner's own activity are silently skipped.
    if (!clip || clip.user_id === viewer_id) return done();

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await supabase
      .from('clip_events')
      .select('id', { count: 'exact', head: true })
      .eq('clip_id', clip_id)
      .eq('event_type', event_type)
      .eq('viewer_id', viewer_id)
      .gte('created_at', since);
    if (countError || (count ?? 0) >= DAILY_LIMITS[event_type]) return done();

    const { error } = await supabase
      .from('clip_events')
      .insert({
        clip_id,
        event_type,
        platform: typeof platform === 'string' ? platform.slice(0, 40) : null,
        viewer_id,
      });

    if (error) {
      console.error('Error inserting clip event:', error);
      return new Response(
        JSON.stringify({ error: 'Failed to track event' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Tracked ${event_type} event for clip ${clip_id}`);

    return done();
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in track-clip-event function:', errorMessage);
    return new Response(
      JSON.stringify({ error: 'Failed to track event' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
