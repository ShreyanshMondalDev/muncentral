import { useNavigate, useOutletContext, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { PageHeader, Field, SubmitButton, ErrorBanner, useSubmit, Spinner } from '@/components/ui';
import { StatusBadge, formatDate, roleLabel } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, ConferenceSettings, MyRoleRow } from '@/types/db';
import { UserPlus } from 'lucide-react';

interface OutletShape {
  conf: Conference;
  settings: ConferenceSettings | null;
  roles: ReturnType<typeof useConferenceRoles>;
}

const ROLE_OPTIONS = [
  'SECRETARY_GENERAL', 'DEPUTY_SECRETARY_GENERAL', 'USG', 'CHAIR', 'VICE_CHAIR',
  'RAPPORTEUR', 'HEAD_DELEGATE', 'DELEGATE', 'OBSERVER',
];

export default function ConferenceOverview() {
  const { conf, settings, roles } = useOutletContext<OutletShape>();
  const navigate = useNavigate();
  const [members, setMembers] = useState<Array<{ id: string; user_id: string; role: string; profile: { display_name: string } | null }>>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('DELEGATE');
  const [addErr, setAddErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!conf) return;
      const { data } = await supabase
        .from('conference_memberships')
        .select('id, user_id, role, profile:profiles(display_name)')
        .eq('conference_id', conf.id)
        .order('created_at');
      setMembers((data as unknown as typeof members) ?? []);
    })();
  }, [conf?.id]);

  const addMember = useSubmit(async () => {
    if (!conf) return;
    const trimmed = email.trim().toLowerCase();
    const { data: userId, error: rpcErr } = await supabase
      .rpc('find_profile_id_by_email', { p_email: trimmed });
    if (rpcErr || !userId) throw new Error('No account found for that email.');
    const { error: insErr } = await supabase
      .from('conference_memberships')
      .insert({ conference_id: conf.id, user_id: userId, role });
    if (insErr) throw new Error(insErr.message);
    await supabase.rpc('log_audit', {
      p_action: 'CONFERENCE_MEMBER_ADDED',
      p_conference_id: conf.id,
      p_target_type: 'profile',
      p_target_id: userId,
      p_details: { role },
    });
    setEmail('');
    const { data } = await supabase
      .from('conference_memberships')
      .select('id, user_id, role, profile:profiles(display_name)')
      .eq('conference_id', conf.id)
      .order('created_at');
    setMembers((data as unknown as typeof members) ?? []);
  });

  if (!conf) return <Spinner />;

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 font-serif text-lg font-semibold">About</h2>
        <p className="max-w-3xl text-sm text-navy-600">
          {conf.description || 'No description yet.'}
        </p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div><dt className="text-xs text-navy-400">Dates</dt><dd className="text-sm">{formatDate(conf.start_date)} – {formatDate(conf.end_date)}</dd></div>
          <div><dt className="text-xs text-navy-400">Location</dt><dd className="text-sm">{conf.location || '—'}</dd></div>
          <div><dt className="text-xs text-navy-400">Ruleset</dt><dd className="text-sm">{settings ? `${settings.ruleset_name} (v${settings.ruleset_version})` : '—'}</dd></div>
        </dl>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold">Your roles</h2>
          <Link to={`/conferences/${conf.id}/delegate`} className="text-sm text-navy-600 hover:underline">
            Go to delegate workspace →
          </Link>
        </div>
        {roles.conference.length === 0 && roles.committee.length === 0 && roles.orgStaff.length === 0 ? (
          <p className="text-sm text-navy-500">No assigned roles yet. A secretariat member can add you below.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {roles.conference.map((r) => (
              <li key={r} className="badge bg-navy-800 text-white">{roleLabel(r)}</li>
            ))}
            {roles.committee.map((r) => (
              <li key={r} className="badge bg-accent-100 text-accent-800">Committee {r.toLowerCase()}</li>
            ))}
            {roles.orgStaff.map((r) => (
              <li key={r} className="badge bg-gold-100 text-gold-700">Org {r.toLowerCase()}</li>
            ))}
          </ul>
        )}
      </section>

      {roles.isSecretariat && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Conference members</h2>
          <div className="card overflow-x-auto p-0">
            <table className="table-base">
              <thead><tr><th>Name</th><th>Role</th></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td>{m.profile?.display_name ?? '—'}</td>
                    <td><StatusBadge status={m.role} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="card mt-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); addMember.submit(); }}>
            <div className="flex-1">
              <Field label="Add member by email" required>
                <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </Field>
            </div>
            <div>
              <Field label="Conference role">
                <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>{roleLabel(r)}</option>
                  ))}
                </select>
              </Field>
            </div>
            <SubmitButton loading={addMember.loading}>
              <UserPlus className="h-4 w-4" aria-hidden /> Add
            </SubmitButton>
          </form>
          <ErrorBanner message={addErr || addMember.error} />
        </section>
      )}

      <section>
        <h2 className="mb-3 font-serif text-lg font-semibold">Quick links</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link to={`/conferences/${conf.id}/committees`} className="card p-4 text-sm hover:shadow-lift">Committees & agenda</Link>
          <Link to={`/conferences/${conf.id}/delegations`} className="card p-4 text-sm hover:shadow-lift">Delegations & registration</Link>
          <Link to={`/conferences/${conf.id}/schedule`} className="card p-4 text-sm hover:shadow-lift">Schedule</Link>
          <button className="card p-4 text-left text-sm hover:shadow-lift" onClick={() => navigate(`/conferences/${conf.id}/announcements`)}>Announcements</button>
        </div>
      </section>
    </div>
  );
}
