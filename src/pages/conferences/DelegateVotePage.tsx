import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Spinner, EmptyState, ErrorBanner } from '@/components/ui';
import { StatusBadge, formatDateTime } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Vote, VoteRecord, Committee } from '@/types/db';
import { CheckCircle2, RefreshCw } from 'lucide-react';

interface OutletShape { conf: Conference; settings: { voting_enabled: boolean } | null; roles: ReturnType<typeof useConferenceRoles> }

const CHOICES = [
  { key: 'FOR' as const, label: 'For', classes: 'bg-success-600 hover:bg-success-700 text-white' },
  { key: 'AGAINST' as const, label: 'Against', classes: 'bg-error-600 hover:bg-error-700 text-white' },
  { key: 'ABSTAIN' as const, label: 'Abstain', classes: 'bg-navy-600 hover:bg-navy-700 text-white' },
];

export default function DelegateVotePage() {
  const { confId } = useParams<{ confId: string }>();
  const { settings } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [myVotes, setMyVotes] = useState<Array<Vote & { committee?: { abbreviation: string } | null }>>([]);
  const [myRecords, setMyRecords] = useState<Record<string, VoteRecord>>({});
  const [myDelegateId, setMyDelegateId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voting, setVoting] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!confId) return;
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data: del } = await supabase
      .from('delegates')
      .select('id')
      .eq('conference_id', confId)
      .eq('linked_user_id', user.id)
      .maybeSingle();
    setMyDelegateId(del?.id ?? null);

    const { data: votes, error: vErr } = await supabase
      .from('votes')
      .select('*, committee:committee_sessions!inner(committee_id, committees(abbreviation)), committees(abbreviation)')
      .eq('committee_sessions.committees.conference_id', confId)
      .order('created_at', { ascending: false });
    if (vErr) {
      setError(vErr.message);
      setMyVotes([]);
    } else {
      setMyVotes((votes as unknown as typeof myVotes) ?? []);
    }

    if (del?.id) {
      const { data: recs } = await supabase
        .from('vote_records')
        .select('*')
        .eq('delegate_id', del.id);
      const map: Record<string, VoteRecord> = {};
      for (const r of recs ?? []) map[r.vote_id] = r;
      setMyRecords(map);
    } else {
      setMyRecords({});
    }
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  const cast = async (voteId: string, choice: 'FOR' | 'AGAINST' | 'ABSTAIN') => {
    setVoting(voteId);
    setError(null);
    const { error: err } = await supabase.rpc('cast_my_vote', {
      p_vote_id: voteId,
      p_choice: choice,
    });
    if (err) {
      setError(
        err.message.includes('cast_my_vote')
          ? 'You can only cast votes as a delegate of this conference.'
          : err.message,
      );
    }
    await load();
    setVoting(null);
  };

  if (!roles.loaded) return <Spinner label="Loading…" />;
  if (roles.loaded && !roles.isDelegate && !roles.isSecretariat) {
    return (
      <EmptyState
        title="Delegates only"
        description="Voting from your device requires a linked delegate record in this conference."
      />
    );
  }
  if (loading) return <Spinner label="Loading votes…" />;

  const openVotes = myVotes.filter((v) => v.status === 'OPEN');
  const closedVotes = myVotes.filter((v) => v.status === 'CLOSED');

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <ErrorBanner message={error} />
      {settings?.voting_enabled === false && (
        <p className="rounded-md bg-warning-50 border border-warning-100 px-4 py-3 text-sm text-warning-700">
          Voting is currently disabled for this conference.
        </p>
      )}

      {!myDelegateId && (
        <p className="text-sm text-navy-500">
          Your account is not linked to a delegate record, so you cannot cast votes. Ask the secretariat to link you.
        </p>
      )}

      <section>
        <h2 className="mb-3 font-serif text-lg font-semibold">Open votes</h2>
        {openVotes.length === 0 ? (
          <p className="text-sm text-navy-400">No votes are open right now. This page updates when your chair opens one.</p>
        ) : (
          openVotes.map((v) => (
            <VoteCard key={v.id} vote={v} myRecord={myRecords[v.id]} canVote={Boolean(myDelegateId)} voting={voting === v.id} onCast={cast} />
          ))
        )}
      </section>

      {closedVotes.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Closed votes</h2>
          <ul className="space-y-2">
            {closedVotes.map((v) => (
              <li key={v.id} className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <div>
                  <p className="font-medium text-navy-900">{v.question}</p>
                  <p className="text-xs text-navy-400">{formatDateTime(v.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {myRecords[v.id] && <span className="badge bg-navy-100 text-navy-700">You voted {myRecords[v.id].choice.toLowerCase()}</span>}
                  <StatusBadge status={v.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function VoteCard({
  vote, myRecord, canVote, voting, onCast,
}: {
  vote: Vote & { committee?: { abbreviation: string } | null };
  myRecord?: VoteRecord;
  canVote: boolean;
  voting: boolean;
  onCast: (voteId: string, choice: 'FOR' | 'AGAINST' | 'ABSTAIN') => void;
}) {
  return (
    <div className="card mb-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-navy-900">{vote.question}</p>
          <p className="text-xs text-navy-400">
            {formatDateTime(vote.created_at)}
            {vote.resolution_id ? ' · Resolution vote' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {myRecord && (
            <span className="badge bg-success-100 text-success-700">
              <CheckCircle2 className="h-3 w-3" aria-hidden /> You voted {myRecord.choice.toLowerCase()}
            </span>
          )}
          <StatusBadge status={vote.status} />
        </div>
      </div>
      {canVote && (
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {CHOICES.map((c) => (
            <button
              key={c.key}
              className={`rounded-lg px-4 py-4 text-sm font-bold uppercase tracking-wide transition-colors disabled:opacity-60 sm:py-5 sm:text-base ${c.classes} ${myRecord?.choice === c.key ? 'ring-4 ring-offset-2 ring-navy-300' : ''}`}
              disabled={voting}
              onClick={() => onCast(vote.id, c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      {myRecord && canVote && (
        <p className="mt-2 flex items-center gap-1 text-xs text-navy-400">
          <RefreshCw className="h-3 w-3" aria-hidden /> You can change your vote while it is open.
        </p>
      )}
    </div>
  );
}
