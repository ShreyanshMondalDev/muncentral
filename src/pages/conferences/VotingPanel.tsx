import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ErrorBanner, EmptyState, Field } from '@/components/ui';
import { StatusBadge } from '@/components/badges';
import type { Vote, VoteRecord, Delegate, Resolution } from '@/types/db';
import { Play, Square, Plus, Trash2 } from 'lucide-react';

interface VotingPanelProps {
  committeeSessionId: string;
  committeeId: string;
  conferenceId: string;
  resolutions: { id: string; title: string }[];
  editable: boolean;
  votingEnabled: boolean;
}

const CHOICES = ['FOR', 'AGAINST', 'ABSTAIN'] as const;
type Choice = (typeof CHOICES)[number];

export default function VotingPanel({
  committeeSessionId, committeeId, conferenceId, resolutions, editable, votingEnabled,
}: VotingPanelProps) {
  const [votes, setVotes] = useState<Vote[]>([]);
  const [records, setRecords] = useState<Record<string, VoteRecord[]>>({});
  const [delegates, setDelegates] = useState<Delegate[]>([]);
  const [newQuestion, setNewQuestion] = useState('');
  const [newResolutionId, setNewResolutionId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: vs, error: vErr } = await supabase
      .from('votes')
      .select('*')
      .eq('committee_session_id', committeeSessionId)
      .order('created_at', { ascending: false });
    if (vErr) setError(vErr.message);
    const list = vs ?? [];
    setVotes(list);
    if (list.length > 0) {
      const { data: rs } = await supabase
        .from('vote_records')
        .select('*')
        .in('vote_id', list.map((v) => v.id));
      const map: Record<string, VoteRecord[]> = {};
      for (const r of rs ?? []) (map[r.vote_id] ??= []).push(r);
      setRecords(map);
    } else {
      setRecords({});
    }
  }, [committeeSessionId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('delegates')
        .select('*')
        .eq('conference_id', conferenceId)
        .order('country_name');
      setDelegates((data ?? []).filter((d) => d.committee_id === committeeId || !d.committee_id));
    })();
  }, [conferenceId, committeeId]);

  if (!votingEnabled) {
    return <p className="text-sm text-navy-400">Voting is disabled for this conference.</p>;
  }

  const openVote = async (question: string, resolutionId?: string) => {
    if (!question.trim()) return;
    const { error: err } = await supabase.from('votes').insert({
      committee_session_id: committeeSessionId,
      question: question.trim(),
      resolution_id: resolutionId || null,
    });
    if (err) setError(err.message);
    setNewQuestion('');
    setNewResolutionId('');
    await load();
  };

  const closeVote = async (id: string) => {
    const { error: err } = await supabase.from('votes').update({ status: 'CLOSED' }).eq('id', id);
    if (err) setError(err.message);
    await load();
  };

  const deleteVote = async (id: string) => {
    if (!window.confirm('Delete this vote and its records?')) return;
    const { error: err } = await supabase.from('votes').delete().eq('id', id);
    if (err) setError(err.message);
    await load();
  };

  const recordChoice = async (voteId: string, delegateId: string, choice: Choice) => {
    const { error: err } = await supabase.rpc('record_vote_choice', {
      p_vote_id: voteId,
      p_delegate_id: delegateId,
      p_choice: choice,
    });
    if (err) setError(
      err.message.includes('record_vote_choice')
        ? 'You do not have permission to record votes for this committee.'
        : err.message,
    );
    await load();
  };

  return (
    <section className="card p-5">
      <h2 className="font-serif text-lg font-semibold">Voting</h2>
      <ErrorBanner message={error} />

      {votes.length === 0 && (
        <p className="mt-2 text-sm text-navy-400">No votes yet. Open a vote below or from a resolution.</p>
      )}

      {votes.map((v) => (
        <VoteCard
          key={v.id}
          vote={v}
          records={records[v.id] ?? []}
          delegates={delegates}
          resolutions={resolutions}
          editable={editable}
          onClose={closeVote}
          onDelete={deleteVote}
          onRecord={recordChoice}
        />
      ))}

      {editable && (
        <div className="mt-4 space-y-2 border-t border-navy-100 pt-4">
          <Field label="Open a new vote">
            <input
              className="input"
              placeholder="Vote question, e.g. “Should the resolution be adopted?”"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              maxLength={300}
            />
          </Field>
          <select
            className="input"
            value={newResolutionId}
            onChange={(e) => setNewResolutionId(e.target.value)}
          >
            <option value="">No linked resolution</option>
            {resolutions.map((r) => (
              <option key={r.id} value={r.id}>{r.title}</option>
            ))}
          </select>
          <button
            className="btn-secondary btn-sm"
            onClick={() => openVote(newQuestion, newResolutionId)}
            disabled={!newQuestion.trim()}
          >
            <Plus className="h-4 w-4" aria-hidden /> Open vote
          </button>
        </div>
      )}
    </section>
  );
}

function VoteCard({
  vote, records, delegates, resolutions, editable, onClose, onDelete, onRecord,
}: {
  vote: Vote;
  records: VoteRecord[];
  delegates: Delegate[];
  resolutions: { id: string; title: string }[];
  editable: boolean;
  onClose: (id: string) => void;
  onDelete: (id: string) => void;
  onRecord: (voteId: string, delegateId: string, choice: Choice) => void;
}) {
  const [rollCall, setRollCall] = useState(false);
  const [rollIdx, setRollIdx] = useState(0);

  const tally = {
    FOR: records.filter((r) => r.choice === 'FOR').length,
    AGAINST: records.filter((r) => r.choice === 'AGAINST').length,
    ABSTAIN: records.filter((r) => r.choice === 'ABSTAIN').length,
  };
  const voted = records.length;
  const resolutionTitle = resolutions.find((r) => r.id === vote.resolution_id)?.title;
  const isOpen = vote.status === 'OPEN';

  const rollOrder = [...delegates].sort((a, b) =>
    (a.country_name ?? a.full_name).localeCompare(b.country_name ?? b.full_name));
  const rollDelegate = rollOrder[rollIdx];

  const nextRoll = (choice: Choice | null) => {
    if (!rollDelegate) return;
    if (choice) onRecord(vote.id, rollDelegate.id, choice);
    if (rollIdx + 1 >= rollOrder.length) setRollCall(false);
    else setRollIdx((i) => i + 1);
  };

  return (
    <div className="mt-4 rounded-lg border border-navy-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-navy-900">{vote.question}</p>
          {resolutionTitle && (
            <p className="text-xs text-navy-400">Resolution: {resolutionTitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={vote.status} />
          {editable && isOpen && (
            <button className="btn-secondary btn-sm" onClick={() => onClose(vote.id)}>
              <Square className="h-4 w-4" aria-hidden /> Close vote
            </button>
          )}
          {editable && (
            <button className="btn-ghost btn-sm" onClick={() => onDelete(vote.id)} aria-label="Delete vote">
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {CHOICES.map((c) => (
          <div key={c} className={`rounded-md px-3 py-2 ${c === 'FOR' ? 'bg-success-50' : c === 'AGAINST' ? 'bg-error-50' : 'bg-navy-50'}`}>
            <p className="text-xl font-bold text-navy-900">{tally[c]}</p>
            <p className="text-xs text-navy-400">{c.toLowerCase()}</p>
          </div>
        ))}
      </div>
      <p className="mt-1 text-right text-xs text-navy-400">{voted} of {delegates.length} recorded</p>

      {editable && isOpen && (
        <div className="mt-3">
          {!rollCall ? (
            <button className="btn-primary btn-sm" onClick={() => { setRollCall(true); setRollIdx(0); }}>
              <Play className="h-4 w-4" aria-hidden /> Start roll call
            </button>
          ) : (
            <div className="rounded-lg bg-navy-50 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-wide text-navy-400">Roll call — {rollIdx + 1} of {rollOrder.length}</p>
                <button className="btn-ghost btn-sm" onClick={() => setRollCall(false)}>End roll call</button>
              </div>
              {rollDelegate ? (
                <>
                  <p className="mt-2 font-serif text-xl font-bold text-navy-900">
                    {rollDelegate.country_name ?? rollDelegate.full_name}
                  </p>
                  <p className="text-xs text-navy-500">{rollDelegate.country_name ? rollDelegate.full_name : 'Delegate'}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {CHOICES.map((c) => (
                      <button
                        key={c}
                        className={c === 'FOR' ? 'btn-primary btn-sm' : c === 'AGAINST' ? 'btn-danger btn-sm' : 'btn-secondary btn-sm'}
                        onClick={() => nextRoll(c)}
                      >
                        {c}
                      </button>
                    ))}
                    <button className="btn-ghost btn-sm" onClick={() => nextRoll(null)}>Skip</button>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm text-navy-500">Roll call complete. Close the vote to finalize the tally.</p>
              )}
            </div>
          )}
        </div>
      )}

      {!isOpen && voted === 0 && (
        <p className="mt-2 text-xs text-navy-300">Vote closed with no votes recorded.</p>
      )}

      {voted > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-navy-500">Recorded votes</summary>
          <ul className="mt-2 grid grid-cols-2 gap-1 text-xs sm:grid-cols-3">
            {records.map((r) => {
              const d = delegates.find((del) => del.id === r.delegate_id);
              return (
                <li key={r.id} className="flex justify-between rounded bg-navy-50 px-2 py-1">
                  <span className="text-navy-700">{d?.country_name ?? d?.full_name ?? 'Unknown'}</span>
                  <span className="font-medium text-navy-500">{r.choice}</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

export function useResolutionsForCommittee(committeeId: string): { id: string; title: string }[] {
  const [resolutions, setResolutions] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('resolutions')
        .select('id, title')
        .eq('committee_id', committeeId)
        .order('created_at', { ascending: false });
      setResolutions((data as Resolution[]) ?? []);
    })();
  }, [committeeId]);
  return resolutions;
}
