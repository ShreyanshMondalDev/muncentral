import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Not authenticated' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => null);
    const delegateId = typeof body?.delegate_id === 'string' ? body.delegate_id : null;
    if (!delegateId) {
      return new Response(JSON.stringify({ error: 'delegate_id is required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Caller must be secretariat / org admin for this delegate's conference.
    const { data: allowed, error: allowedErr } = await supabase
      .rpc('can_invite_delegates_by_delegate', { p_delegate_id: delegateId });
    if (allowedErr || allowed !== true) {
      return new Response(JSON.stringify({ error: 'Not permitted to invite delegates' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: delegate, error: delErr } = await admin
      .from('delegates')
      .select('id, full_name, email, country_name, country_flag, conference_id, committee:committees(name, abbreviation)')
      .eq('id', delegateId)
      .maybeSingle();
    if (delErr || !delegate?.email) {
      return new Response(JSON.stringify({ error: delErr?.message ?? 'Delegate has no email address' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Supabase sends the invitation email (link to set a password).
    const { error: inviteErr } = await admin.auth.inviteUserByEmail(delegate.email, {
      data: {\n        display_name: delegate.full_name,\n        country_name: delegate.country_name ?? '',\n        country_flag: delegate.country_flag ?? '',\n        committee_name: delegate.committee?.name ?? '',\n        committee_abbreviation: delegate.committee?.abbreviation ?? '',\n        conference_id: delegate.conference_id,\n      },
    });

    const { error: logErr } = await admin.from('delegate_invites').insert({
      conference_id: delegate.conference_id,
      delegate_id: delegate.id,
      email: delegate.email,
      invited_by: user.id,
      status: inviteErr ? 'FAILED' : 'SENT',
    });
    if (logErr) {
      return new Response(JSON.stringify({ error: `Invite sent but not logged: ${logErr.message}` }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (inviteErr) {
      return new Response(
        JSON.stringify({ error: inviteErr.message.includes('already')
          ? 'That person already has an account. They can sign in directly.' : inviteErr.message }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
