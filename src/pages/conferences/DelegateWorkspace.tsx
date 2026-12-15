import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext, Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Field, SubmitButton, ErrorBanner, useSubmit, Spinner, EmptyState } from '@/components/ui';
import { StatusBadge, formatDateTime } from '@/components/badges';
import { countryFlag } from '@/lib/flags';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Delegate, Committee, PositionPaper, Session } from '@/types/db';
import { Megaphone } from 'lucide-react';

interface OutletShape { conf: Conference; settings: ConferenceSettingsShape | null; roles: ReturnType<typeof useConferenceRoles> }
interface ConferenceSettingsShape { position_papers_enabled: boolean; resolutions_enabled: boolean }
type Announcement = { id: string; title: string; body: string; committee_id: string | null; created_at: string; priority: string };

export default function DelegateWorkspace() {
  const { confId } = useParams<{ confId: string }>();
  const { conf, settings } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [myDelegates, setMyDelegates] = useState<(Delegate & { committee: Committee | null })[]>([]);
  const [papers, setPapers] = useState<Record<string, PositionPaper>>({});
  const [sessions, setSessions] = useState<Session[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const [delRes, sesRes, annRes] = await Promise.all([
      supabase.from('delegates').select('*, committee:committees(*)').eq('conference_id', confId).eq('linked_user_id', user.id),
      supabase.from('sessions').select('*').eq('conference_id', confId).gte('ends_at', new Date().toISOString()).order('starts_at').limit(5),
      supabase.from('announcements').select('*').eq('conference_id', confId).order('created_at', { ascending: false }).limit(5),
    ]);
    if (delRes.error) setError(delRes.error.message);
    const myDel = (delRes.data as unknown as (Delegate & { committee: Committee | null })[]) ?? [];
    setMyDelegates(myDel);
    setSessions(sesRes.data ?? []);
    setAnnouncements(annRes.data ?? []);
    if (myDel.length > 0) {
      const { data: ppData } = await supabase
        .from('position_papers')
        .select('*')
        .in('delegate_id', myDel.map((d) => d.id));
      const map: Record<string, PositionPaper> = {};
      for (const p of ppData ?? []) map[p.delegate_id] = p;
      setPapers(map);
    }
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner label="Loading your workspace…" />;

  if (myDelegates.length === 0) {
    return (
      <EmptyState
        title="You are not linked to a delegate record"
        description="Ask your head delegate or the secretariat to link your account to a delegate record with your country allocation."
      />
    );
  }

  return (
    <div className="space-y-8">
      <ErrorBanner message={error} />
      {myDelegates.map((d) => (
        <DelegateCard
          key={d.id}
          delegate={d}
          paper={papers[d.id]}
          papersEnabled={settings?.position_papers_enabled !== false}
          confId={confId!}
          onSaved={load}
        />
      ))}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold">Upcoming sessions</h2>
          <Link to={`/conferences/${confId}/schedule`} className="text-sm text-navy-600 hover:underline">Full schedule →</Link>
        </div>
        {sessions.length === 0 ? (
          <p className="text-sm text-navy-400">No upcoming sessions.</p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((s) => (
              <li key={s.id} className="card p-3 text-sm">
                <span className="font-medium">{s.name}</span>
                <span className="text-navy-400"> · {formatDateTime(s.starts_at)}{s.room ? ` · Room ${s.room}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold">Announcements</h2>
          <Link to={`/conferences/${confId}/announcements`} className="text-sm text-navy-600 hover:underline">All →</Link>
        </div>
        {announcements.length === 0 ? (
          <p className="text-sm text-navy-400">No announcements.</p>
        ) : (
          <ul className="space-y-2">
            {announcements.map((a) => (
              <li key={a.id} className="card p-4">
                <p className="flex items-center gap-2 font-medium text-navy-900">
                  <Megaphone className="h-4 w-4 text-navy-400" aria-hidden /> {a.title}
                </p>
                <p className="mt-1 text-sm text-navy-600">{a.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DelegateCard({
  delegate, paper, papersEnabled, confId, onSaved,
}: {
  delegate: Delegate & { committee: Committee | null };
  paper?: PositionPaper;
  papersEnabled: boolean;
  confId: string;
  onSaved: () => void;
}) {
  const editing = !paper;
  const [topic, setTopic] = useState(paper?.topic ?? '');
  const [body, setBody] = useState(paper?.body ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (submit: boolean) => {
    setSaving(true);
    setError(null);
    setSaved(false);
    let paperId = paper?.id;
    if (!paperId) {
      const { data: inserted, error: insErr } = await supabase
        .from('position_papers')
        .insert({
          delegate_id: delegate.id,
          conference_id: delegate.conference_id,
          committee_id: delegate.committee_id!,
          topic,
          body,
          status: submit ? 'SUBMITTED' : 'DRAFT',
          submitted_at: submit ? new Date().toISOString() : null,
        })
        .select()
        .single();
      if (insErr) { setError(insErr.message); setSaving(false); return; }
      paperId = inserted.id;
    } else {
      const { error: updErr } = await supabase
        .from('position_papers')
        .update({
          topic,
          body,
          status: submit ? 'SUBMITTED' : paper!.status,
          submitted_at: submit ? new Date().toISOString() : paper!.submitted_at,
        })
        .eq('id', paperId);
      if (updErr) { setError(updErr.message); setSaving(false); return; }
    }
    if (topic || body) {
      const { data: maxRow } = await supabase
        .from('position_paper_versions')
        .select('version')
        .eq('position_paper_id', paperId)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle();
      await supabase.from('position_paper_versions').insert({
        position_paper_id: paperId,
        version: (maxRow?.version ?? 0) + 1,
        topic,
        body,
      });
    }
    setSaved(true);
    setSaving(false);
    onSaved();
  };

  const canEdit = !paper || paper.status === 'DRAFT' || paper.status === 'RETURNED';

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-semibold">
            {delegate.country_name ? `${countryFlag(delegate.country_name)} ${delegate.country_name}` : delegate.full_name}
            {delegate.country_name ? ` — ${delegate.full_name}` : ''}
          </h2>
          <p className="text-xs text-navy-400">
            {delegate.committee ? `${delegate.committee.abbreviation} · ${delegate.committee.name}` : 'No committee assigned'}
          </p>
        </div>
        {paper && <StatusBadge status={paper.status} />}
      </div>

      {papersEnabled ? (
        canEdit ? (
          <div className="mt-4 space-y-4">
            <Field label="Topic">
              <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} />
            </Field>
            <Field label="Position paper">
              <textarea className="input min-h-40" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Your country's position, past actions, and proposed solutions…" />
            </Field>
            <ErrorBanner message={error} />
            {saved && <p className="text-sm text-success-700">Saved.</p>}
            <div className="flex gap-2">
              <button className="btn-secondary" disabled={saving} onClick={() => save(false)}>Save draft</button>
              <button className="btn-primary" disabled={saving} onClick={() => save(true)}>Submit for review</button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            {paper?.review_note && (
              <p className="rounded-md bg-warning-50 border border-warning-100 p-3 text-sm text-warning-700">
                Reviewer note: {paper.review_note}
              </p>
            )}
            <p className="whitespace-pre-wrap text-sm text-navy-700">{paper?.body}</p>
          </div>
        )
      ) : (
        <p className="mt-4 text-sm text-navy-400">Position papers are disabled for this conference.</p>
      )}
      <p className="mt-2 text-xs text-navy-300">Conference: {confId.slice(0, 8)}…</p>
    </section>
  );
}
