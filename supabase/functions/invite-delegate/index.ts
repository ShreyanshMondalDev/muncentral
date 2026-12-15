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

    // Prefer Resend for delivery (rich personalized email, no Supabase free-tier
    // rate limits); fall back to Supabase's built-in invite email without a key.
    const resendKey = Deno.env.get('RESEND_API_KEY');

    const userMetaData = {
      display_name: delegate.full_name,
      country_name: delegate.country_name ?? '',
      country_flag: delegate.country_flag ?? '',
      committee_name: delegate.committee?.name ?? '',
      committee_abbreviation: delegate.committee?.abbreviation ?? '',
      conference_id: delegate.conference_id,
    };

    let inviteErr: string | null = null;
    if (resendKey) {
      // Create the pending account and get a single-use set-password link.
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: 'invite',
        email: delegate.email,
        options: { data: userMetaData },
      });
      const actionLink = linkData?.properties?.action_link;
      if (linkErr || !actionLink) {
        inviteErr = linkErr?.message.includes('already')
          ? 'That person already has an account. They can sign in directly.'
          : linkErr?.message ?? 'Could not create the invitation link.';
      } else {
        const flag = delegate.country_flag ?? '';
        const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;background:#f6f7f9;padding:24px;margin:0">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb;overflow:hidden">
    <div style="background:#0f2545;padding:24px;text-align:center">
      <h1 style="color:#ffffff;font-size:20px;margin:0">You're invited to MUN Central</h1>
    </div>
    <div style="padding:24px;color:#1f2937;font-size:14px;line-height:1.6">
      <p style="margin:0 0 12px">Hello ${escapeHtml(delegate.full_name)},</p>
      <p style="margin:0 0 16px">You have been invited to represent <strong>${flag} ${escapeHtml(delegate.country_name ?? 'your country')}</strong> on the <strong>${escapeHtml(delegate.committee?.name ?? 'committee')}</strong> (${escapeHtml(delegate.committee?.abbreviation ?? '')}).</p>
      <p style="margin:0 0 24px"><a href="${actionLink}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">Accept your invitation and create your account</a></p>
      <p style="margin:0;color:#6b7280;font-size:12px">This link is single-use and lets you choose a password. If you weren't expecting this invitation, you can ignore this email.</p>
    </div>
  </div>
</body></html>`;
        const sendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: Deno.env.get('RESEND_FROM') ?? 'MUN Central <onboarding@resend.dev>',
            to: [delegate.email],
            subject: `Your delegate invitation — ${flag} ${delegate.country_name ?? ''} · ${delegate.committee?.abbreviation ?? 'Committee'}`,
            html,
          }),
        });
        if (!sendRes.ok) {
          const detail = await sendRes.text().catch(() => '');
          inviteErr = `Resend rejected the email (${sendRes.status}). ${detail.slice(0, 200)}`;
        }
      }
    } else {
      const { error } = await admin.auth.admin.inviteUserByEmail(delegate.email, {
        data: userMetaData,
      });
      inviteErr = error?.message ?? null;
    }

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
