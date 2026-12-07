import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Field, SubmitButton, ErrorBanner, useSubmit, Spinner, EmptyState } from '@/components/ui';
import { StatusBadge, formatDateTime } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Resolution, ResolutionVersion, ResolutionClause, Committee, AgendaItem, Delegate, ResolutionComment, Profile } from '@/types/db';
import { Plus, Trash2, ChevronUp, ChevronDown, MessageCircle, Send } from 'lucide-react';

interface OutletShape { conf: Conference; roles: ReturnType<typeof useConferenceRoles> }
type ClauseDraft = { id?: string; clause_type: 'PREAMBULATORY' | 'OPERATIVE'; text: string };

export default function ResolutionsPage() {
  const { confId } = useParams<{ confId: string }>();
  const { conf } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [newForm, setNewForm] = useState({ title: '', committee_id: '', agenda_item_id: '' });

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const [res, com, ag] = await Promise.all([
      supabase.from('resolutions').select('*').eq('conference_id', confId).order('created_at', { ascending: false }),
      supabase.from('committees').select('*').eq('conference_id', confId).order('display_order'),
      supabase.from('agenda_items').select('*, committees!inner(conference_id)').eq('committees.conference_id', confId).order('display_order'),
    ]);
    if (res.error) setError(res.error.message);
    setResolutions(res.data ?? []);
    setCommittees(com.data ?? []);
    setAgenda((ag.data as unknown as AgendaItem[]) ?? []);
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  const create = useSubmit(async () => {
    if (!confId) return;
    const { data: { user } } = await supabase.auth.getUser();
    const { data: newRes, error: err } = await supabase
      .from('resolutions')
      .insert({
        conference_id: confId,
        committee_id: newForm.committee_id,
        agenda_item_id: newForm.agenda_item_id || null,
        title: newForm.title,
        submitted_by: user?.id ?? null,
        status: 'DRAFT',
      })
      .select()
      .single();
    if (err) throw new Error(err.message);
    setNewForm({ title: '', committee_id: '', agenda_item_id: '' });
    setSelected(newRes.id);
    await load();
  });

  if (loading) return <Spinner label="Loading resolutions…" />;

  const current = resolutions.find((r) => r.id === selected);

  return (
    <div className="space-y-8">
      <ErrorBanner message={error} />
      {resolutions.length === 0 ? (
        <EmptyState title="No resolutions yet" description="Create a draft resolution to start adding preambulatory and operative clauses. During lobbying, every delegate in the conference can read drafts and leave comments." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {resolutions.map((r) => (
            <li key={r.id}>
              <button
                className={`card w-full p-4 text-left transition-shadow hover:shadow-lift ${selected === r.id ? 'ring-2 ring-navy-300' : ''}`}
                onClick={() => setSelected(r.id)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">{r.title}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-xs text-navy-400">
                  {committees.find((c) => c.id === r.committee_id)?.abbreviation ?? 'Committee'}
                  {' · '}{formatDateTime(r.updated_at)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}

      {current && <ResolutionEditor key={current.id} resolution={current} roles={roles} onSaved={load} />}

      {(roles.isSecretariat || roles.isStaffOverride || roles.isDelegate) && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">New draft resolution</h2>
          <form className="card grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); create.submit(); }}>
            <Field label="Title" required>
              <input className="input" value={newForm.title} onChange={(e) => setNewForm((f) => ({ ...f, title: e.target.value }))} required placeholder="Improving maritime security cooperation" />
            </Field>
            <Field label="Committee" required>
              <select className="input" value={newForm.committee_id} onChange={(e) => setNewForm((f) => ({ ...f, committee_id: e.target.value }))} required>
                <option value="">Select committee</option>
                {committees.map((c) => <option key={c.id} value={c.id}>{c.abbreviation}</option>)}
              </select>
            </Field>
            <Field label="Agenda topic">
              <select className="input" value={newForm.agenda_item_id} onChange={(e) => setNewForm((f) => ({ ...f, agenda_item_id: e.target.value }))}>
                <option value="">None</option>
                {agenda.filter((a) => !newForm.committee_id || a.committee_id === newForm.committee_id).map((a) => (
                  <option key={a.id} value={a.id}>{a.title}</option>
                ))}
              </select>
            </Field>
            <div><SubmitButton loading={create.loading}>Create draft</SubmitButton></div>
          </form>
        </section>
      )}
    </div>
  );
}

function ResolutionEditor({
  resolution, roles, onSaved,
}: {
  resolution: Resolution;
  roles: ReturnType<typeof useConferenceRoles>;
  onSaved: () => void;
}) {
  const isStaff = roles.isSecretariat || roles.isStaffOverride || roles.isChair;
  const [versions, setVersions] = useState<ResolutionVersion[]>([]);
  const [clauses, setClauses] = useState<ResolutionClause[]>([]);
  const [activeVersion, setActiveVersion] = useState<string | null>(null);
  const [title, setTitle] = useState(resolution.title);
  const [drafts, setDrafts] = useState<ClauseDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const loadVersion = useCallback(async (versionId: string) => {
    const { data } = await supabase
      .from('resolution_clauses')
      .select('*')
      .eq('resolution_version_id', versionId)
      .order('ordinal');
    setClauses(data ?? []);
    setActiveVersion(versionId);
    setDrafts((data ?? []).map((c) => ({ id: c.id, clause_type: c.clause_type, text: c.text })));
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id ?? null);
      const { data: vs } = await supabase
        .from('resolution_versions')
        .select('*')
        .eq('resolution_id', resolution.id)
        .order('version', { ascending: false });
      setVersions(vs ?? []);
      if (vs && vs.length > 0) await loadVersion(vs[0].id);
      else setDrafts([{ clause_type: 'PREAMBULATORY', text: '' }]);
    })();
  }, [resolution.id, loadVersion]);

  const editable = !isStaff && currentUserId !== null && resolution.submitted_by === currentUserId && ['DRAFT', 'RETURNED', 'SUBMITTED'].includes(resolution.status);

  const saveVersion = async (newStatus?: Resolution['status']) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: maxRow } = await supabase
      .from('resolution_versions')
      .select('version')
      .eq('resolution_id', resolution.id)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextVersion = (maxRow?.version ?? 0) + 1;
    const { data: rv, error: rvErr } = await supabase
      .from('resolution_versions')
      .insert({ resolution_id: resolution.id, version: nextVersion, title, created_by: user?.id ?? null })
      .select()
      .single();
    if (rvErr) { setError(rvErr.message); setBusy(false); return; }
    const rows = drafts
      .filter((d) => d.text.trim())
      .map((d, i) => ({
        resolution_version_id: rv.id,
        clause_type: d.clause_type,
        ordinal: i + 1,
        text: d.text.trim(),
      }));
    if (rows.length > 0) {
      const { error: cErr } = await supabase.from('resolution_clauses').insert(rows);
      if (cErr) { setError(cErr.message); setBusy(false); return; }
    }
    const { error: updErr } = await supabase
      .from('resolutions')
      .update({
        title,
        status: newStatus ?? resolution.status,
        submitted_by: newStatus === 'SUBMITTED' ? user?.id : resolution.submitted_by,
      })
      .eq('id', resolution.id);
    if (updErr) { setError(updErr.message); setBusy(false); return; }
    await supabase.rpc('log_audit', {
      p_action: newStatus === 'SUBMITTED' ? 'RESOLUTION_SUBMITTED' : 'RESOLUTION_SAVED',
      p_conference_id: resolution.conference_id,
      p_target_type: 'resolution',
      p_target_id: resolution.id,
      p_details: { version: nextVersion },
    });
    setSaved(true);
    setBusy(false);
    onSaved();
    const { data: vs } = await supabase
      .from('resolution_versions')
      .select('*')
      .eq('resolution_id', resolution.id)
      .order('version', { ascending: false });
    setVersions(vs ?? []);
    await loadVersion(rv.id);
  };

  const review = async (status: 'APPROVED' | 'REJECTED' | 'RETURNED') => {
    setBusy(true);
    setError(null);
    const note = window.prompt(`Add a short review note for "${status.toLowerCase()}":`) ?? '';
    const { error: err } = await supabase
      .from('resolutions')
      .update({ status, reviewed_by: (await supabase.auth.getUser()).data.user?.id ?? null, review_note: note })
      .eq('id', resolution.id);
    if (err) setError(err.message);
    else {
      await supabase.rpc('log_audit', {
        p_action: `RESOLUTION_${status}`,
        p_conference_id: resolution.conference_id,
        p_target_type: 'resolution',
        p_target_id: resolution.id,
      });
      onSaved();
    }
    setBusy(false);
  };

  const move = (i: number, dir: -1 | 1) => {
    const next = [...drafts];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setDrafts(next);
  };

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-lg font-semibold">Editing: {resolution.title}</h2>
        <StatusBadge status={resolution.status} />
      </div>

      <div className="mt-4">
        <Field label="Title">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} disabled={!editable && !isStaff} maxLength={200} />
        </Field>
      </div>

      <div className="mt-4 space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-navy-500">Clauses (in order)</h3>
        {drafts.map((d, i) => (
          <div key={i} className="flex items-start gap-2">
            <select
              className="input max-w-44"
              value={d.clause_type}
              disabled={!editable && !isStaff}
              onChange={(e) => setDrafts((ds) => ds.map((x, j) => (j === i ? { ...x, clause_type: e.target.value as ClauseDraft['clause_type'] } : x)))}
            >
              <option value="PREAMBULATORY">Preambulatory</option>
              <option value="OPERATIVE">Operative</option>
            </select>
            <textarea
              className="input min-h-16 flex-1"
              value={d.text}
              disabled={!editable && !isStaff}
              placeholder={d.clause_type === 'PREAMBULATORY' ? 'Noting that…' : 'Decides that…'}
              onChange={(e) => setDrafts((ds) => ds.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            />
            <div className="flex flex-col gap-1">
              <button type="button" className="btn-ghost btn-sm" onClick={() => move(i, -1)} aria-label="Move up"><ChevronUp className="h-4 w-4" /></button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => move(i, 1)} aria-label="Move down"><ChevronDown className="h-4 w-4" /></button>
            </div>
            <button type="button" className="btn-ghost btn-sm mt-1" onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))} aria-label="Remove clause">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        {(editable || isStaff) && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setDrafts((ds) => [...ds, { clause_type: 'OPERATIVE', text: '' }])}
          >
            <Plus className="h-4 w-4" aria-hidden /> Add clause
          </button>
        )}
      </div>

      <ErrorBanner message={error} />
      {saved && <p className="mt-2 text-sm text-success-700">Saved as a new version.</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {(editable || isStaff) && (
          <>
            <button className="btn-secondary" disabled={busy} onClick={() => saveVersion()}>Save version</button>
            {!isStaff && resolution.status !== 'SUBMITTED' && (
              <button className="btn-primary" disabled={busy} onClick={() => saveVersion('SUBMITTED')}>Submit for review</button>
            )}
          </>
        )}
        {isStaff && resolution.status === 'SUBMITTED' && (
          <>
            <button className="btn-primary" disabled={busy} onClick={() => review('APPROVED')}>Approve</button>
            <button className="btn-secondary" disabled={busy} onClick={() => review('RETURNED')}>Request changes</button>
            <button className="btn-danger" disabled={busy} onClick={() => review('REJECTED')}>Reject</button>
          </>
        )}
      </div>

      {versions.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-navy-500">Version history</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {versions.map((v) => (
              <li key={v.id}>
                <button
                  className={`badge ${activeVersion === v.id ? 'bg-navy-800 text-white' : 'bg-navy-100 text-navy-700'}`}
                  onClick={() => loadVersion(v.id)}
                >
                  v{v.version} · {formatDateTime(v.created_at)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AmendmentsPanel resolution={resolution} canPropose={roles.isDelegate} isStaff={isStaff} />
      <CommentsPanel resolution={resolution} />
    </section>
  );
}

type Amendment = {
  id: string;
  resolution_id: string;
  amendment_type: 'ADDITIVE' | 'STRIKING' | 'AMENDING';
  clause_ordinal: number | null;
  text: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';
  created_at: string;
  proposed_by: string | null;
};

function AmendmentsPanel({
  resolution, canPropose, isStaff,
}: {
  resolution: Resolution;
  canPropose: boolean;
  isStaff: boolean;
}) {
  const [amendments, setAmendments] = useState<Amendment[]>([]);
  const [clauses, setClauses] = useState<ResolutionClause[]>([]);
  const [draft, setDraft] = useState({ amendment_type: 'ADDITIVE', clause_ordinal: '', text: '' });
  const [error, setError] = useState<string | null>(null);
  const [delegateId, setDelegateId] = useState<string | null>(null);
  const [authorUserId, setAuthorUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      if (!cancelled) setAuthorUserId(user.id);
      const { data, error: delegateError } = await supabase
        .from('delegates')
        .select('id')
        .eq('conference_id', resolution.conference_id)
        .eq('linked_user_id', user.id)
        .maybeSingle();
      if (!cancelled) {
        if (delegateError) setError(delegateError.message);
        setDelegateId(data?.id ?? null);
      }
    })();
    return () => { cancelled = true; };
  }, [resolution.conference_id]);

  const load = useCallback(async () => {
    const versionId = await activeVersionOf(resolution.id);
    const [aRes, cRes] = await Promise.all([
      supabase.from('amendments').select('*').eq('resolution_id', resolution.id).order('created_at', { ascending: false }),
      versionId
        ? supabase.from('resolution_clauses').select('*').eq('resolution_version_id', versionId).order('ordinal')
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (aRes.error) setError(aRes.error.message);
    else setAmendments(aRes.data ?? []);
    if (cRes.error) setError(cRes.error.message);
    setClauses(cRes.data ?? []);
  }, [resolution.id]);

  const activeVersionOf = async (resolutionId: string): Promise<string> => {
    const { data } = await supabase
      .from('resolution_versions')
      .select('id')
      .eq('resolution_id', resolutionId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.id ?? '';
  };

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel(`resolution-amendments-${resolution.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'amendments',
        filter: `resolution_id=eq.${resolution.id}`,
      }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [resolution.id, load]);

  const propose = async () => {
    if (!draft.text.trim() || !delegateId) { setError('A linked delegate account is required to propose an amendment.'); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Please sign in again to propose an amendment.'); return; }
    const { error: err } = await supabase.from('amendments').insert({
      resolution_id: resolution.id,
      amendment_type: draft.amendment_type,
      clause_ordinal: draft.clause_ordinal ? Number(draft.clause_ordinal) : null,
      text: draft.text.trim(),
      proposed_by: user.id,
    });
    if (err) setError(err.message);
    else setDraft({ amendment_type: 'ADDITIVE', clause_ordinal: '', text: '' });
    await load();
  };

  const decide = async (id: string, status: 'ACCEPTED' | 'REJECTED') => {
    const { error: err } = await supabase.from('amendments').update({ status }).eq('id', id);
    if (err) setError(err.message);
    await load();
  };

  const withdraw = async (id: string) => {
    const { error: err } = await supabase.from('amendments').update({ status: 'WITHDRAWN' }).eq('id', id);
    if (err) setError(err.message);
    await load();
  };

  return (
    <div className="mt-6 border-t border-navy-100 pt-4">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy-500">
        Amendments
        <span className="flex items-center gap-1 font-normal normal-case text-success-700">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-500 opacity-75" aria-hidden />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success-600" aria-hidden />
          </span>
          live
        </span>
      </h3>
      <ErrorBanner message={error} />
      <ul className="mt-3 space-y-2">
        {amendments.map((a) => (
          <li key={a.id} className="flex items-start justify-between gap-2 rounded border border-navy-100 p-3 text-sm">
            <div>
              <p className="font-medium text-navy-800">
                {a.amendment_type}{a.clause_ordinal ? ` · clause ${a.clause_ordinal}` : ''}
              </p>
              <p className="text-navy-600">{a.text}</p>
            </div>
            <div className="flex items-center gap-1">
              <StatusBadge status={a.status} />
              {isStaff && a.status === 'PENDING' && (
                <>
                  <button className="btn-ghost btn-sm" onClick={() => decide(a.id, 'ACCEPTED')}>Accept</button>
                  <button className="btn-ghost btn-sm" onClick={() => decide(a.id, 'REJECTED')}>Reject</button>
                </>
              )}
              {a.status === 'PENDING' && canPropose && a.proposed_by === authorUserId && (
                <button className="btn-ghost btn-sm" onClick={() => withdraw(a.id)}>Withdraw</button>
              )}
            </div>
          </li>
        ))}
        {amendments.length === 0 && <li className="text-sm text-navy-400">No amendments proposed.</li>}
      </ul>

      {canPropose && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-2">
            <select
              className="input max-w-40"
              value={draft.amendment_type}
              onChange={(e) => setDraft((d) => ({ ...d, amendment_type: e.target.value }))}
            >
              <option value="ADDITIVE">Add clause</option>
              <option value="AMENDING">Amend clause</option>
              <option value="STRIKING">Strike clause</option>
            </select>
            <select
              className="input max-w-40"
              value={draft.clause_ordinal}
              onChange={(e) => setDraft((d) => ({ ...d, clause_ordinal: e.target.value }))}
            >
              <option value="">No target clause</option>
              {clauses.map((c) => (
                <option key={c.id} value={c.ordinal}>
                  {c.clause_type === 'PREAMBULATORY' ? 'Pre' : 'Op'} {c.ordinal}
                </option>
              ))}
            </select>
          </div>
          <textarea
            className="input min-h-16"
            placeholder="Amendment text, e.g. “Insert: further emphasising…”"
            value={draft.text}
            onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
          />
          <button className="btn-secondary btn-sm" onClick={propose} disabled={!draft.text.trim()}>
            Propose amendment
          </button>
        </div>
      )}
    </div>
  );
}

function CommentsPanel({ resolution }: { resolution: Resolution }) {
  const [comments, setComments] = useState<Array<ResolutionComment & { author?: Profile | null }>>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('resolution_comments')
      .select('*, author:profiles(display_name)')
      .eq('resolution_id', resolution.id)
      .order('created_at', { ascending: true });
    if (err) setError(err.message);
    setComments((data as unknown as Array<ResolutionComment & { author?: Profile | null }>) ?? []);
  }, [resolution.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const channel = supabase
      .channel(`resolution-comments-${resolution.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'resolution_comments',
        filter: `resolution_id=eq.${resolution.id}`,
      }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [resolution.id, load]);

  const post = async () => {
    const text = draft.trim();
    if (!text) return;
    setPosting(true);
    setError(null);
    const { error: err } = await supabase.from('resolution_comments').insert({
      resolution_id: resolution.id,
      body: text,
    });
    if (err) setError(err.message);
    else setDraft('');
    setPosting(false);
    await load();
  };

  return (
    <div className="mt-6 border-t border-navy-100 pt-4">
      <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy-500">
        <MessageCircle className="h-3.5 w-3.5" aria-hidden /> Comments
        <span className="flex items-center gap-1 font-normal normal-case text-success-700">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-500 opacity-75" aria-hidden />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success-600" aria-hidden />
          </span>
          live
        </span>
      </h3>
      <ErrorBanner message={error} />
      <ul className="mt-3 space-y-2">
        {comments.map((c) => (
          <li key={c.id} className="rounded border border-navy-100 bg-navy-50/50 p-3 text-sm">
            <p className="text-xs font-medium text-navy-500">
              {c.author?.display_name ?? 'Member'} · {formatDateTime(c.created_at)}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-navy-800">{c.body}</p>
          </li>
        ))}
        {comments.length === 0 && <li className="text-sm text-navy-400">No comments yet. Start the lobbying discussion.</li>}
      </ul>
      <div className="mt-3 flex items-start gap-2">
        <textarea
          className="input min-h-10 flex-1"
          style={{ minHeight: '2.5rem' }}
          rows={1}
          maxLength={2000}
          placeholder="Add a comment for other delegates…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="btn-secondary btn-sm mt-1" onClick={post} disabled={posting || !draft.trim()} aria-label="Post comment">
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
