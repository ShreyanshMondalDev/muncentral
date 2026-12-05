import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { PageHeader, Field, SubmitButton, ErrorBanner, useSubmit, Spinner, EmptyState } from '@/components/ui';
import { StatusBadge, formatTime } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Session, Committee } from '@/types/db';

interface OutletShape { conf: Conference; roles: ReturnType<typeof useConferenceRoles> }

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SchedulePage() {
  const { confId } = useParams<{ confId: string }>();
  const { conf } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', room: '', committee_id: '', starts_at: '', ends_at: '' });

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const [sRes, cRes] = await Promise.all([
      supabase.from('sessions').select('*').eq('conference_id', confId).order('starts_at'),
      supabase.from('committees').select('*').eq('conference_id', confId).order('display_order'),
    ]);
    if (sRes.error) setError(sRes.error.message);
    setSessions(sRes.data ?? []);
    setCommittees(cRes.data ?? []);
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  const canManage = roles.isSecretariat || roles.isStaffOverride || roles.isChair;

  const addSession = useSubmit(async () => {
    if (!confId) return;
    if (form.ends_at <= form.starts_at) throw new Error('End time must be after start time.');
    const { error: err } = await supabase.from('sessions').insert({
      conference_id: confId,
      name: form.name,
      room: form.room || null,
      committee_id: form.committee_id || null,
      starts_at: new Date(form.starts_at).toISOString(),
      ends_at: new Date(form.ends_at).toISOString(),
    });
    if (err) throw new Error(err.message);
    setForm({ name: '', room: '', committee_id: '', starts_at: '', ends_at: '' });
    await load();
  });

  if (loading) return <Spinner label="Loading schedule…" />;

  const filtered = filter ? sessions.filter((s) => s.committee_id === filter) : sessions;

  return (
    <div className="space-y-8">
      <ErrorBanner message={error} />
      <div className="flex items-center gap-3">
        <label className="text-sm text-navy-500" htmlFor="committee-filter">Filter by committee</label>
        <select id="committee-filter" className="input max-w-56" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All</option>
          {committees.map((c) => <option key={c.id} value={c.id}>{c.abbreviation}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No sessions scheduled" description="Add conference sessions with times and rooms to build the schedule." />
      ) : (
        <ol className="space-y-3">
          {filtered.map((s) => (
            <li key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-semibold text-navy-900">{s.name}</p>
                <p className="text-xs text-navy-400">
                  {new Date(s.starts_at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  {' · '}{formatTime(s.starts_at)} – {formatTime(s.ends_at)}
                  {s.room ? ` · Room ${s.room}` : ''}
                  {s.committee_id ? ` · ${committees.find((c) => c.id === s.committee_id)?.abbreviation ?? ''}` : ''}
                </p>
              </div>
              <StatusBadge status={s.status} />
            </li>
          ))}
        </ol>
      )}

      {canManage && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Add session</h2>
          <form className="card grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); addSession.submit(); }}>
            <Field label="Session name" required>
              <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required placeholder="Opening ceremony" />
            </Field>
            <Field label="Room">
              <input className="input" value={form.room} onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))} />
            </Field>
            <Field label="Committee (optional)">
              <select className="input" value={form.committee_id} onChange={(e) => setForm((f) => ({ ...f, committee_id: e.target.value }))}>
                <option value="">Whole conference</option>
                {committees.map((c) => <option key={c.id} value={c.id}>{c.abbreviation}</option>)}
              </select>
            </Field>
            <div />
            <Field label="Starts at" required>
              <input type="datetime-local" className="input" required value={form.starts_at} onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))} />
            </Field>
            <Field label="Ends at" required>
              <input type="datetime-local" className="input" required value={form.ends_at} onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))} />
            </Field>
            <div><SubmitButton loading={addSession.loading}>Add to schedule</SubmitButton></div>
          </form>
        </section>
      )}
    </div>
  );
}
