import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { PageHeader, Spinner, ErrorBanner, Field, SubmitButton, useSubmit, EmptyState } from '@/components/ui';
import { RoleBadge, StatusBadge, formatDate } from '@/components/badges';
import type { Organisation, OrganisationMembership, Conference, Profile } from '@/types/db';
import { useAuth } from '@/context/AuthContext';
import { Trash2, UserPlus } from 'lucide-react';

type MembershipWithProfile = OrganisationMembership & { profile: Profile | null };
type ConferenceWithOrg = Conference & { organisation_id: string | null };

export default function OrganisationDetail() {
  const { orgId } = useParams<{ orgId: string }>();
  const { profile: me } = useAuth();
  const [org, setOrg] = useState<Organisation | null>(null);
  const [members, setMembers] = useState<MembershipWithProfile[]>([]);
  const [conferences, setConferences] = useState<ConferenceWithOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    const [orgRes, memRes, confRes] = await Promise.all([
      supabase.from('organisations').select('*').eq('id', orgId).maybeSingle(),
      supabase
        .from('organisation_memberships')
        .select('*, profile:profiles(*)')
        .eq('organisation_id', orgId)
        .order('created_at'),
      supabase.from('conferences').select('*').eq('organisation_id', orgId).order('start_date'),
    ]);
    if (orgRes.error || memRes.error || confRes.error) {
      setError(orgRes.error?.message || memRes.error?.message || confRes.error?.message || 'Failed to load.');
    } else {
      setOrg(orgRes.data);
      setMembers((memRes.data as unknown as MembershipWithProfile[]) ?? []);
      setConferences(confRes.data ?? []);
    }
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  const myRole = members.find((m) => m.user_id === me?.id)?.role;
  const canManage = myRole === 'OWNER' || myRole === 'ADMIN' || myRole === 'COORDINATOR';

  const addMember = useSubmit(async () => {
    if (!orgId) return;
    const email = inviteEmail.trim().toLowerCase();
    if (!email) throw new Error('Enter an email address.');
    // Look up user by email is not possible client-side; invite by creating a
    // membership for an existing profile matched via profiles table is not
    // possible either. We use an edge-function-free approach: ask the user to
    // sign up first, then match by display name/email is unavailable. So we
    // insert membership only when the profile exists (matched by email in
    // profiles is not stored). Instead: create membership pending user join.
    // For MVP: allow adding by email only if that user already signed up and
    // their email is exposed via an RPC. We implement a safe fallback:
    // insert into organisation_memberships is only possible with a user_id.
    // So we call a helper RPC `find_profile_by_email` if available; otherwise
    // show a clear message.
    const { data: userId, error: rpcErr } = await supabase
      .rpc('find_profile_id_by_email', { p_email: email });
    if (rpcErr || !userId) {
      throw new Error(
        'No MUN Central account found for that email. Ask them to sign up first, then add them here.',
      );
    }
    const { error: insertErr } = await supabase
      .from('organisation_memberships')
      .insert({ organisation_id: orgId, user_id: userId, role: inviteRole });
    if (insertErr) throw new Error(insertErr.message);
    await supabase.rpc('log_audit', {
      p_action: 'ORG_MEMBER_ADDED',
      p_organisation_id: orgId,
      p_target_type: 'profile',
      p_target_id: userId,
      p_details: { role: inviteRole },
    });
    setInviteEmail('');
    await load();
  });

  const removeMember = async (userId: string) => {
    if (!orgId) return;
    if (!window.confirm('Remove this member from the organisation?')) return;
    const { error: delErr } = await supabase
      .from('organisation_memberships')
      .delete()
      .eq('organisation_id', orgId)
      .eq('user_id', userId);
    if (delErr) setError(delErr.message);
    else await load();
  };

  const changeRole = async (userId: string, newRole: string) => {
    if (!orgId) return;
    const { error: updErr } = await supabase
      .from('organisation_memberships')
      .update({ role: newRole })
      .eq('organisation_id', orgId)
      .eq('user_id', userId);
    if (updErr) setError(updErr.message);
    else {
      await supabase.rpc('log_audit', {
        p_action: 'ORG_MEMBER_ROLE_CHANGED',
        p_organisation_id: orgId,
        p_target_type: 'profile',
        p_target_id: userId,
        p_details: { new_role: newRole },
      });
      await load();
    }
  };

  if (loading) return <Spinner label="Loading organisation…" />;
  if (!org) return <EmptyState title="Organisation not found" description="You may not have access." />;

  return (
    <div>
      <PageHeader
        title={org.name}
        subtitle={org.description || undefined}
        actions={<Link to={`/conferences/new?org=${org.id}`} className="btn-primary">New conference</Link>}
      />
      <ErrorBanner message={error || addMember.error} />

      <section className="mb-10">
        <h2 className="mb-3 font-serif text-lg font-semibold">Conferences</h2>
        {conferences.length === 0 ? (
          <EmptyState title="No conferences yet" description="Conferences you create under this organisation will appear here." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {conferences.map((c) => (
              <li key={c.id}>
                <Link to={`/conferences/${c.id}`} className="card block p-4 hover:shadow-lift">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy-900">{c.name}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1 text-xs text-navy-400">{formatDate(c.start_date)} · {c.location || 'Location TBC'}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-serif text-lg font-semibold">Members</h2>
        <div className="card overflow-x-auto p-0">
          <table className="table-base">
            <thead>
              <tr><th>Name</th><th>Role</th><th>Joined</th><th /></tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>{m.profile?.display_name ?? 'Unknown'}</td>
                  <td>
                    {canManage && m.user_id !== me?.id ? (
                      <select
                        className="input max-w-40"
                        value={m.role}
                        onChange={(e) => changeRole(m.user_id, e.target.value)}
                      >
                        {['OWNER', 'ADMIN', 'COORDINATOR', 'TEACHER', 'MEMBER'].map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    ) : (
                      <RoleBadge role={m.role} />
                    )}
                  </td>
                  <td>{formatDate(m.created_at)}</td>
                  <td className="text-right">
                    {canManage && m.user_id !== me?.id && (
                      <button className="btn-ghost btn-sm" onClick={() => removeMember(m.user_id)} aria-label="Remove member">
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {canManage && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Add a member</h2>
          <form className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-end" onSubmit={addMember.submit}>
            <div className="flex-1">
              <Field label="Member's account email" required hint="They must already have an account on MUN Central.">
                <input
                  type="email"
                  className="input"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </Field>
            </div>
            <div>
              <Field label="Role">
                <select className="input" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                  {['MEMBER', 'TEACHER', 'COORDINATOR', 'ADMIN'].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </Field>
            </div>
            <SubmitButton loading={addMember.loading}>
              <UserPlus className="h-4 w-4" aria-hidden /> Add
            </SubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
