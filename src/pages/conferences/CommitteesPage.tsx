import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { PageHeader, Field, SubmitButton, ErrorBanner, useSubmit, Spinner, EmptyState } from '@/components/ui';
import { RoleBadge } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Committee, AgendaItem, CommitteeAssignment, Conference, Profile } from '@/types/db';

interface OutletShape {
  conf: Conference;
  roles: ReturnType<typeof useConferenceRoles>;
}

type AssignmentWithProfile = CommitteeAssignment & { profile: Profile | null };

export default function CommitteesPage() {
  const { confId } = useParams<{ confId: string }>();
  const { conf, roles } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [agenda, setAgenda] = useState<Record<string, AgendaItem[]>>({});
  const [assignments, setAssignments] = useState<Record<string, AssignmentWithProfile[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newCommittee, setNewCommittee] = useState({ name: '', abbreviation: '', room: '', committee_type: 'REGULAR' });
  const [agendaDraft, setAgendaDraft] = useState<Record<string, string>>({});
  const [chairEmail, setChairEmail] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const { data: comms, error: cErr } = await supabase
      .from('committees')
      .select('*')
      .eq('conference_id', confId)
      .order('display_order');
    if (cErr) setError(cErr.message);
    setCommittees(comms ?? []);
    if (comms) {
      const ids = comms.map((c) => c.id);
      const [agendaRes, assignRes] = await Promise.all([
        supabase.from('agenda_items').select('*').in('committee_id', ids).order('display_order'),
        supabase.from('committee_assignments').select('*, profile:profiles(display_name)').in('committee_id', ids),
      ]);
      const agendaMap: Record<string, AgendaItem[]> = {};
      for (const a of agendaRes.data ?? []) {
        (agendaMap[a.committee_id] ??= []).push(a);
      }
      setAgenda(agendaMap);
      const assignMap: Record<string, AssignmentWithProfile[]> = {};
      for (const a of (assignRes.data as unknown as AssignmentWithProfile[]) ?? []) {
        (assignMap[a.committee_id] ??= []).push(a);
      }
      setAssignments(assignMap);
    }
    setLoading(false);
  }, [confId]);

  useEffect(() => {
    load();
  }, [load]);

  const canManageCommittees =
    roles?.isSecretariat || (roles?.committee.length ?? 0) > 0;

  const addCommittee = useSubmit(async () => {
    if (!confId) return;
    const { error: err } = await supabase.from('committees').insert({
      conference_id: confId,
      name: newCommittee.name,
      abbreviation: newCommittee.abbreviation.toUpperCase(),
      room: newCommittee.room || null,
      committee_type: newCommittee.committee_type,
    });
    if (err) throw new Error(err.message);
    setNewCommittee({ name: '', abbreviation: '', room: '', committee_type: 'REGULAR' });
    await load();
  });

  const addAgendaItem = useSubmit(async () => {});
  void addAgendaItem;

  const submitAgendaItem = async (committeeId: string) => {
    const title = agendaDraft[committeeId]?.trim();
    if (!title) return;
    const { error: err } = await supabase.from('agenda_items').insert({
      committee_id: committeeId,
      title,
      display_order: (agenda[committeeId]?.length ?? 0) + 1,
    });
    if (err) setError(err.message);
    else {
      setAgendaDraft((d) => ({ ...d, [committeeId]: '' }));
      await load();
    }
  };

  const addChair = async (committeeId: string) => {
    const email = chairEmail[committeeId]?.trim().toLowerCase();
    if (!email) return;
    const { data: userId, error: rpcErr } = await supabase
      .rpc('find_profile_id_by_email', { p_email: email });
    if (rpcErr || !userId) {
      setError('No account found for that email.');
      return;
    }
    const { error: err } = await supabase
      .from('committee_assignments')
      .insert({ committee_id: committeeId, user_id: userId, role: 'CHAIR' });
    if (err) setError(err.message);
    else {
      setChairEmail((c) => ({ ...c, [committeeId]: '' }));
      await load();
    }
  };

  if (loading) return <Spinner label="Loading committees…" />;
  if (!conf) return <EmptyState title="Conference not found" />;

  return (
    <div className="space-y-8">
      <ErrorBanner message={error} />
      {committees.length === 0 ? (
        <EmptyState
          title="No committees yet"
          description="Create your first committee to start building the agenda and assigning delegates."
        />
      ) : (
        committees.map((c) => (
          <section key={c.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-serif text-lg font-semibold text-navy-900">
                  {c.abbreviation} — {c.name}
                </h2>
                <p className="text-xs text-navy-400">
                  {c.committee_type.replace(/_/g, ' ')}{c.room ? ` · Room ${c.room}` : ''}
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-500">Agenda</h3>
                <ul className="space-y-1 text-sm">
                  {(agenda[c.id] ?? []).map((a) => (
                    <li key={a.id} className="flex items-start gap-2">
                      <span className="mt-0.5 text-navy-300">{a.display_order}.</span>
                      <span>{a.title}</span>
                    </li>
                  ))}
                  {(agenda[c.id] ?? []).length === 0 && <li className="text-navy-400">No agenda items.</li>}
                </ul>
                {canManageCommittees && (
                  <div className="mt-2 flex gap-2">
                    <input
                      className="input"
                      placeholder="New agenda topic"
                      value={agendaDraft[c.id] ?? ''}
                      onChange={(e) => setAgendaDraft((d) => ({ ...d, [c.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && submitAgendaItem(c.id)}
                    />
                    <button className="btn-secondary btn-sm" onClick={() => submitAgendaItem(c.id)}>Add</button>
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-500">Chairs</h3>
                <ul className="space-y-1 text-sm">
                  {(assignments[c.id] ?? []).map((a) => (
                    <li key={a.id} className="flex items-center gap-2">
                      <RoleBadge role={a.role} />
                      {a.profile?.display_name ?? 'Unknown'}
                    </li>
                  ))}
                  {(assignments[c.id] ?? []).length === 0 && <li className="text-navy-400">No chairs assigned.</li>}
                </ul>
                {roles?.isSecretariat && (
                  <div className="mt-2 flex gap-2">
                    <input
                      className="input"
                      type="email"
                      placeholder="Chair's account email"
                      value={chairEmail[c.id] ?? ''}
                      onChange={(e) => setChairEmail((d) => ({ ...d, [c.id]: e.target.value }))}
                    />
                    <button className="btn-secondary btn-sm" onClick={() => addChair(c.id)}>Assign</button>
                  </div>
                )}
              </div>
            </div>
          </section>
        ))
      )}

      {roles?.isSecretariat && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Add committee</h2>
          <form
            className="card grid gap-4 p-5 sm:grid-cols-2"
            onSubmit={(e) => { e.preventDefault(); addCommittee.submit(); }}
          >
            <Field label="Name" required>
              <input className="input" value={newCommittee.name} onChange={(e) => setNewCommittee((c) => ({ ...c, name: e.target.value }))} required placeholder="Disarmament and International Security" />
            </Field>
            <Field label="Abbreviation" required>
              <input className="input" value={newCommittee.abbreviation} onChange={(e) => setNewCommittee((c) => ({ ...c, abbreviation: e.target.value }))} required placeholder="DISEC" maxLength={12} />
            </Field>
            <Field label="Type">
              <select className="input" value={newCommittee.committee_type} onChange={(e) => setNewCommittee((c) => ({ ...c, committee_type: e.target.value }))}>
                {['REGULAR', 'GENERAL_ASSEMBLY', 'SECURITY_COUNCIL', 'ECOSOC', 'SPECIALIZED', 'CRISIS', 'SPECIAL'].map((t) => (
                  <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </Field>
            <Field label="Room">
              <input className="input" value={newCommittee.room} onChange={(e) => setNewCommittee((c) => ({ ...c, room: e.target.value }))} />
            </Field>
            <div><SubmitButton loading={addCommittee.loading}>Create committee</SubmitButton></div>
          </form>
        </section>
      )}
    </div>
  );
}
