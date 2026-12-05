import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Field, ErrorBanner, Spinner, EmptyState, SubmitButton, useSubmit } from '@/components/ui';
import { StatusBadge } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Committee, CommitteeSession, Delegate, SpeakerEntry, Motion, Attendance } from '@/types/db';
import { Play, Pause, Check, Trash2, ArrowUp, ArrowDown, Plus, Timer } from 'lucide-react';
import VotingPanel, { useResolutionsForCommittee } from '@/pages/conferences/VotingPanel';

interface OutletShape { conf: Conference; settings: { speaking_time_seconds: number; voting_enabled: boolean } | null; roles: ReturnType<typeof useConferenceRoles> }

interface MotionDraft { motion_type: string; description: string }

const MOTION_TYPES = [
  'MODERATED_CAUCUS', 'UNMODERATED_CAUCUS', 'SPEAKING_TIME_CHANGE', 'ROLLOVER_DEBATE',
  'EXTENSION', 'CLOSURE_DEBATE', 'CLOSURE_SESSION', 'TABLING',
  'POINT_OF_ORDER', 'POINT_OF_INFORMATION', 'POINT_OF_PERSONAL_PRIVILEGE',
  'RIGHT_OF_REPLY', 'DIVISION_OF_QUESTION', 'APPEAL_CHAIR_DECISION', 'OTHER',
];

export default function ProceedingsPage() {
  const { confId } = useParams<{ confId: string }>();
  const { settings } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const votingEnabled = settings?.voting_enabled !== false;
  const roles = useConferenceRoles(confId);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [activeCommittee, setActiveCommittee] = useState<string>('');
  const [sessions, setSessions] = useState<CommitteeSession[]>([]);
  const [activeSession, setActiveSession] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!confId) return;
      const { data } = await supabase
        .from('committees')
        .select('*')
        .eq('conference_id', confId)
        .order('display_order');
      const comms = data ?? [];
      setCommittees(comms);
      if (comms.length > 0) setActiveCommittee(comms[0].id);
      setLoading(false);
    })();
  }, [confId]);

  const loadSessions = useCallback(async () => {
    if (!activeCommittee) return;
    const { data, error: err } = await supabase
      .from('committee_sessions')
      .select('*')
      .eq('committee_id', activeCommittee)
      .order('session_number', { ascending: false });
    if (err) setError(err.message);
    setSessions(data ?? []);
    if (data && data.length > 0) setActiveSession(data[0].id);
    else setActiveSession('');
  }, [activeCommittee]);

  useEffect(() => { loadSessions(); }, [loadSessions]);

  const isChairOfActive =
    roles.isSecretariat || roles.isStaffOverride ||
    (activeCommittee && roles.committee.length > 0);

  const createSession = async () => {
    if (!activeCommittee || sessions.length === 0) return;
    const nextNum = Math.max(0, ...sessions.map((s) => s.session_number)) + 1;
    const { error: err } = await supabase.from('committee_sessions').insert({
      committee_id: activeCommittee,
      session_number: nextNum,
      speaking_time_seconds: settings?.speaking_time_seconds ?? 60,
    });
    if (err) setError(err.message);
    await loadSessions();
  };

  if (loading) return <Spinner label="Loading proceedings…" />;
  if (committees.length === 0) {
    return <EmptyState title="No committees" description="Create a committee first to run proceedings." />;
  }

  const current = sessions.find((s) => s.id === activeSession);

  return (
    <div className="space-y-6">
      <ErrorBanner message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Field label="Committee">
          <select className="input" value={activeCommittee} onChange={(e) => setActiveCommittee(e.target.value)}>
            {committees.map((c) => <option key={c.id} value={c.id}>{c.abbreviation}</option>)}
          </select>
        </Field>
        {sessions.length > 0 && (
          <Field label="Session">
            <select className="input" value={activeSession} onChange={(e) => setActiveSession(e.target.value)}>
              {sessions.map((s) => <option key={s.id} value={s.id}>Session {s.session_number}</option>)}
            </select>
          </Field>
        )}
        {isChairOfActive && (
          <button className="btn-secondary btn-sm mt-4" onClick={createSession}>
            <Plus className="h-4 w-4" aria-hidden /> New session
          </button>
        )}
      </div>

      {current ? (
        <ProceedingPanel
          key={current.id}
          session={current}
          editable={Boolean(isChairOfActive)}
          roles={roles}
          conferenceId={confId!}
          votingEnabled={votingEnabled}
        />
      ) : (
        <EmptyState title="No sessions for this committee" description="Create a session to open the speakers list, take attendance, and manage motions." />
      )}
    </div>
  );
}

function ProceedingPanel({
  session, editable, roles, conferenceId, votingEnabled,
}: {
  session: CommitteeSession;
  editable: boolean;
  roles: ReturnType<typeof useConferenceRoles>;
  conferenceId: string;
  votingEnabled: boolean;
}) {
  const [entries, setEntries] = useState<SpeakerEntry[]>([]);
  const [delegates, setDelegates] = useState<Delegate[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [motions, setMotions] = useState<Motion[]>([]);
  const [newMotion, setNewMotion] = useState<MotionDraft>({ motion_type: 'MODERATED_CAUCUS', description: '' });
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [eRes, aRes, mRes] = await Promise.all([
      supabase.from('speakers_list_entries').select('*, delegates(full_name, country_name)').eq('committee_session_id', session.id).order('position'),
      supabase.from('attendance').select('*').eq('committee_session_id', session.id),
      supabase.from('motions').select('*').eq('committee_session_id', session.id).order('created_at', { ascending: false }),
    ]);
    if (eRes.error) setError(eRes.error.message);
    setEntries((eRes.data as unknown as SpeakerEntry[]) ?? []);
    setAttendance(aRes.data ?? []);
    setMotions(mRes.data ?? []);
  }, [session.id]);

  useEffect(() => {
    (async () => {
      // Load delegates of the committee's conference
      const { data: cData } = await supabase
        .from('committees')
        .select('conference_id')
        .eq('id', session.committee_id)
        .maybeSingle();
      if (cData) {
        const { data: dels } = await supabase.from('delegates').select('*').eq('conference_id', cData.conference_id);
        setDelegates(dels ?? []);
      }
    })();
  }, [session.committee_id]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const addSpeaker = async (delegateId: string) => {
    if (!delegateId) return;
    const position = entries.length > 0 ? Math.max(...entries.map((e) => e.position)) + 1 : 1;
    const { error: err } = await supabase.from('speakers_list_entries').insert({
      committee_session_id: session.id,
      delegate_id: delegateId,
      position,
      speaking_time_seconds: session.speaking_time_seconds,
    });
    if (err) setError(err.message);
    await loadAll();
  };

  const moveEntry = async (entry: SpeakerEntry, dir: -1 | 1) => {
    const idx = entries.findIndex((e) => e.id === entry.id);
    const swap = entries[idx + dir];
    if (!swap) return;
    const updates = [
      supabase.from('speakers_list_entries').update({ position: swap.position }).eq('id', entry.id),
      supabase.from('speakers_list_entries').update({ position: entry.position }).eq('id', swap.id),
    ];
    for (const u of updates) {
      const { error: err } = await u;
      if (err) setError(err.message);
    }
    await loadAll();
  };

  const completeEntry = async (entry: SpeakerEntry) => {
    const { error: err } = await supabase
      .from('speakers_list_entries')
      .update({ status: 'COMPLETED', completed_at: new Date().toISOString() })
      .eq('id', entry.id);
    if (err) setError(err.message);
    await loadAll();
  };

  const removeEntry = async (id: string) => {
    const { error: err } = await supabase.from('speakers_list_entries').delete().eq('id', id);
    if (err) setError(err.message);
    await loadAll();
  };

  const raiseMotion = async () => {
    if (!newMotion.description.trim()) return;
    const { error: err } = await supabase.from('motions').insert({
      committee_session_id: session.id,
      motion_type: newMotion.motion_type,
      description: newMotion.description,
    });
    if (err) setError(err.message);
    setNewMotion({ motion_type: 'MODERATED_CAUCUS', description: '' });
    await loadAll();
  };

  const decideMotion = async (id: string, status: 'PASSED' | 'FAILED') => {
    const { error: err } = await supabase.from('motions').update({ status }).eq('id', id);
    if (err) setError(err.message);
    await loadAll();
  };

  const setAttendanceStatus = async (delegateId: string, status: Attendance['status']) => {
    const existing = attendance.find((a) => a.delegate_id === delegateId);
    const { error: err } = existing
      ? await supabase.from('attendance').update({ status }).eq('id', existing.id)
      : await supabase.from('attendance').insert({ committee_session_id: session.id, delegate_id: delegateId, status });
    if (err) setError(err.message);
    await loadAll();
  };

  const resolutions = useResolutionsForCommittee(session.committee_id);

  return (
    <div className="space-y-6">
      <ErrorBanner message={error} />
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <h2 className="font-serif text-lg font-semibold">Session {session.session_number}</h2>
          <StatusBadge status={session.status} />
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-secondary btn-sm"
              onClick={async () => {
                await supabase.from('committee_sessions').update({
                  status: session.status === 'IN_SESSION' ? 'SUSPENDED' : 'IN_SESSION',
                  opened_at: session.opened_at ?? new Date().toISOString(),
                }).eq('id', session.id);
                await loadAll();
              }}
            >
              {session.status === 'IN_SESSION' ? 'Suspend' : session.status === 'SUSPENDED' ? 'Resume' : 'Open session'}
            </button>
            <button
              className="btn-ghost btn-sm"
              onClick={async () => {
                await supabase.from('committee_sessions').update({ status: 'CLOSED', closed_at: new Date().toISOString() }).eq('id', session.id);
                await loadAll();
              }}
            >
              Close
            </button>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SpeakersListPanel
          entries={entries}
          delegates={delegates}
          defaultTime={session.speaking_time_seconds ?? 60}
          editable={editable}
          onAdd={addSpeaker}
          onMove={moveEntry}
          onComplete={completeEntry}
          onRemove={removeEntry}
        />
        <div className="space-y-6">
          <VotingPanel
            committeeSessionId={session.id}
            committeeId={session.committee_id}
            conferenceId={conferenceId}
            resolutions={resolutions}
            editable={editable}
            votingEnabled={votingEnabled}
          />
          <AttendancePanel delegates={delegates} attendance={attendance} editable={editable} onSet={setAttendanceStatus} />
          <MotionsPanel motions={motions} editable={editable} newMotion={newMotion} setNewMotion={setNewMotion} onRaise={raiseMotion} onDecide={decideMotion} />
        </div>
      </div>
    </div>
  );
}

function SpeakersListPanel({
  entries, delegates, defaultTime, editable, onAdd, onMove, onComplete, onRemove,
}: {
  entries: SpeakerEntry[];
  delegates: Delegate[];
  defaultTime: number;
  editable: boolean;
  onAdd: (delegateId: string) => void;
  onMove: (e: SpeakerEntry, dir: -1 | 1) => void;
  onComplete: (e: SpeakerEntry) => void;
  onRemove: (id: string) => void;
}) {
  const [addId, setAddId] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(defaultTime);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSecondsLeft(defaultTime);
    setRunning(false);
  }, [defaultTime, entries.length]);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        setSecondsLeft((s) => {
          if (s <= 1) { setRunning(false); return 0; }
          return s - 1;
        });
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  const pending = useMemo(() => entries.filter((e) => e.status === 'PENDING'), [entries]);
  const currentSpeaker = pending[currentIdx];

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg font-semibold">Speakers list</h2>
        <span className="text-xs text-navy-400">{pending.length} pending</span>
      </div>

      {currentSpeaker && (
        <div className="mt-4 rounded-lg border border-navy-100 bg-navy-50 p-4 text-center">
          <p className="text-xs uppercase tracking-wide text-navy-400">Now speaking</p>
          <p className="font-semibold text-navy-900">
            {currentSpeaker.country_name ?? currentSpeaker.full_name}
          </p>
          <p className="mt-2 font-mono text-4xl font-bold text-navy-800" role="timer" aria-live="off">
            {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}
          </p>
          <div className="mt-2 flex justify-center gap-2">
            <button className="btn-secondary btn-sm" onClick={() => setRunning((r) => !r)}>
              {running ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button className="btn-ghost btn-sm" onClick={() => { setSecondsLeft(defaultTime); setRunning(false); }}>
              <Timer className="h-4 w-4" aria-hidden /> Reset
            </button>
            {editable && (
              <button className="btn-primary btn-sm" onClick={() => { onComplete(currentSpeaker); setRunning(false); }}>
                <Check className="h-4 w-4" aria-hidden /> Done
              </button>
            )}
          </div>
        </div>
      )}

      <ul className="mt-4 space-y-1">
        {entries.map((e, i) => (
          <li key={e.id} className="flex items-center justify-between rounded px-2 py-1.5 text-sm odd:bg-navy-50/60">
            <span className="flex items-center gap-2">
              <span className="text-navy-300 w-6">{i + 1}.</span>
              <span className={e.status === 'COMPLETED' ? 'text-navy-300 line-through' : ''}>
                {e.country_name ?? e.full_name}
              </span>
              {e.status !== 'PENDING' && <StatusBadge status={e.status} />}
            </span>
            {editable && (
              <span className="flex gap-1">
                <button className="btn-ghost btn-sm" onClick={() => onMove(e, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button className="btn-ghost btn-sm" onClick={() => onMove(e, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                <button className="btn-ghost btn-sm" onClick={() => onRemove(e.id)} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button>
              </span>
            )}
          </li>
        ))}
        {entries.length === 0 && <li className="text-sm text-navy-400">No speakers yet.</li>}
      </ul>

      {editable && (
        <div className="mt-3 flex gap-2">
          <select className="input max-w-56" value={addId} onChange={(e) => setAddId(e.target.value)}>
            <option value="">Add speaker…</option>
            {delegates.map((d) => (
              <option key={d.id} value={d.id}>{d.country_name ?? d.full_name} — {d.full_name}</option>
            ))}
          </select>
          <button className="btn-secondary btn-sm" onClick={() => { onAdd(addId); setAddId(''); }}>Add</button>
        </div>
      )}
    </section>
  );
}

function AttendancePanel({
  delegates, attendance, editable, onSet,
}: {
  delegates: Delegate[];
  attendance: Attendance[];
  editable: boolean;
  onSet: (delegateId: string, status: Attendance['status']) => void;
}) {
  const statusOf = (id: string) => attendance.find((a) => a.delegate_id === id)?.status;
  return (
    <section className="card p-5">
      <h2 className="font-serif text-lg font-semibold">Attendance</h2>
      <div className="mt-3 space-y-1">
        {delegates.map((d) => (
          <div key={d.id} className="flex items-center justify-between gap-2 py-1 text-sm">
            <span>{d.country_name ?? d.full_name}</span>
            {editable ? (
              <select className="input max-w-36" value={statusOf(d.id) ?? ''} onChange={(e) => onSet(d.id, e.target.value as Attendance['status'])}>
                <option value="">Not recorded</option>
                {['PRESENT', 'PRESENT_VOTING', 'ABSENT', 'EXCUSED'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
              </select>
            ) : (
              <StatusBadge status={statusOf(d.id) ?? 'ABSENT'} />
            )}
          </div>
        ))}
        {delegates.length === 0 && <p className="text-sm text-navy-400">No delegates in this committee's conference yet.</p>}
      </div>
    </section>
  );
}

function MotionsPanel({
  motions, editable, newMotion, setNewMotion, onRaise, onDecide,
}: {
  motions: Motion[];
  editable: boolean;
  newMotion: { motion_type: string; description: string };
  setNewMotion: (m: MotionDraft) => void;
  onRaise: () => void;
  onDecide: (id: string, status: 'PASSED' | 'FAILED') => void;
}) {
  return (
    <section className="card p-5">
      <h2 className="font-serif text-lg font-semibold">Motions & points</h2>
      <ul className="mt-3 space-y-2">
        {motions.map((m) => (
          <li key={m.id} className="flex items-start justify-between gap-2 border-b border-navy-50 pb-2 text-sm">
            <div>
              <p className="font-medium">{m.motion_type.replace(/_/g, ' ')}</p>
              <p className="text-xs text-navy-500">{m.description}</p>
            </div>
            {editable && m.status === 'PENDING' ? (
              <span className="flex gap-1">
                <button className="btn-ghost btn-sm" onClick={() => onDecide(m.id, 'PASSED')}>Pass</button>
                <button className="btn-ghost btn-sm" onClick={() => onDecide(m.id, 'FAILED')}>Fail</button>
              </span>
            ) : (
              <StatusBadge status={m.status} />
            )}
          </li>
        ))}
        {motions.length === 0 && <li className="text-sm text-navy-400">No motions raised.</li>}
      </ul>
      {editable && (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); onRaise(); }}>
          <select className="input" value={newMotion.motion_type} onChange={(e) => setNewMotion({ ...newMotion, motion_type: e.target.value })}>
            {MOTION_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
          </select>
          <input className="input" placeholder="Description" value={newMotion.description} onChange={(e) => setNewMotion({ ...newMotion, description: e.target.value })} />
          <button type="submit" className="btn-secondary btn-sm">Raise motion</button>
        </form>
      )}
    </section>
  );
}
