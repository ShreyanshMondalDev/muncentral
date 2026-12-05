import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Field, SubmitButton, ErrorBanner, useSubmit, Spinner, EmptyState } from '@/components/ui';
import { StatusBadge, formatDateTime } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Announcement, Committee } from '@/types/db';

interface OutletShape { conf: Conference; roles: ReturnType<typeof useConferenceRoles> }

export default function AnnouncementsPage() {
  const { confId } = useParams<{ confId: string }>();
  const { conf } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [items, setItems] = useState<Announcement[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', body: '', committee_id: '', priority: 'NORMAL' });

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const [annRes, comRes] = await Promise.all([
      supabase.from('announcements').select('*').eq('conference_id', confId).order('created_at', { ascending: false }),
      supabase.from('committees').select('*').eq('conference_id', confId).order('display_order'),
    ]);
    if (annRes.error) setError(annRes.error.message);
    setItems(annRes.data ?? []);
    setCommittees(comRes.data ?? []);
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  const canPost = roles.isSecretariat || roles.isStaffOverride || roles.isChair;

  const post = useSubmit(async () => {
    if (!confId) return;
    const { error: err } = await supabase.from('announcements').insert({
      conference_id: confId,
      title: form.title,
      body: form.body,
      committee_id: form.committee_id || null,
      priority: form.priority,
    });
    if (err) throw new Error(err.message);
    setForm({ title: '', body: '', committee_id: '', priority: 'NORMAL' });
    await load();
  });

  const remove = async (id: string) => {
    if (!window.confirm('Delete this announcement?')) return;
    const { error: err } = await supabase.from('announcements').delete().eq('id', id);
    if (err) setError(err.message);
    else await load();
  };

  if (loading) return <Spinner label="Loading announcements…" />;

  return (
    <div className="space-y-8">
      <ErrorBanner message={error || post.error} />
      {items.length === 0 ? (
        <EmptyState title="No announcements" description="Conference-wide and committee announcements will appear here." />
      ) : (
        <ul className="space-y-3">
          {items.map((a) => (
            <li key={a.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-navy-900">{a.title}</h2>
                  <p className="text-xs text-navy-400">
                    {formatDateTime(a.created_at)}
                    {a.committee_id ? ` · ${committees.find((c) => c.id === a.committee_id)?.abbreviation ?? 'Committee'}` : ' · Conference-wide'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.priority} />
                  {canPost && (
                    <button className="btn-ghost btn-sm" onClick={() => remove(a.id)}>Delete</button>
                  )}
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-navy-700">{a.body}</p>
            </li>
          ))}
        </ul>
      )}

      {canPost && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Post announcement</h2>
          <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); post.submit(); }}>
            <Field label="Title" required>
              <input className="input" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required maxLength={120} />
            </Field>
            <Field label="Message" required>
              <textarea className="input min-h-24" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} required maxLength={2000} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Audience">
                <select className="input" value={form.committee_id} onChange={(e) => setForm((f) => ({ ...f, committee_id: e.target.value }))}>
                  <option value="">Whole conference</option>
                  {committees.map((c) => <option key={c.id} value={c.id}>{c.abbreviation}</option>)}
                </select>
              </Field>
              <Field label="Priority">
                <select className="input" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
                  {['LOW', 'NORMAL', 'URGENT'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </Field>
            </div>
            <SubmitButton loading={post.loading}>Post</SubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
