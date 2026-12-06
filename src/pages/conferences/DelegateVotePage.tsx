import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Spinner, EmptyState, ErrorBanner } from '@/components/ui';
import { StatusBadge, formatDateTime } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, Vote, VoteRecord } from '@/types/db';
import { CheckCircle2, RefreshCw } from 'lucide-react';

interface OutletShape { conf: Conference; settings: { voting_enabled: boolean } | null; roles: ReturnType<typeof useConferenceRoles> }

type VoteRow = Vote & { committee_session?: { committees?: { abbreviation?: string } | null } | null };
type Tally = { FOR: number; AGAINST: number; ABSTAIN: number };

const CHOICES = [
  { key: 'FOR' as const, label: 'For', classes: 'bg-success-600 hover:bg-success-700 text-white' },
  { key: 'AGAINST' as const, label: 'Against', classes: 'bg-error-600 hover:bg-error-700 text-white' },
  { key: 'ABSTAIN' as const, label: 'Abstain', classes: 'bg-navy-600 hover:bg-navy-700 text-white' },
];

const emptyTally = (): Tally => ({ FOR: 0, AGAINST: 0, ABSTAIN: 0 });

export default function DelegateVotePage() {
  const { confId } = useParams<{ confId: string }>();
  const { settings } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [votes, setVotes] = useState<VoteRow[]>([]);
  const [myRecords, setMyRecords] = useState<Record<string, VoteRecord>>({});
  const [tallies, setTallies] = useState<Record<string, Tally>>({});
  const [totalDelegates, setTotalDelegates] = useState<number | null>(null);
  const [myDelegateId, setMyDelegateId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voting, setVoting] = useState<string | null>(null);

  const load = useCallback(async (showSpinner: boolean) => {
    if (!confId) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const delRes = supabase
      .from('delegates')
      .select('id')
      .eq('conference_id', confId)
      .eq('linked_user_id', user.id)
      .maybeSingle();

    const countRes = totalDelegates === null
      ? supabase.from('delegates').select('id', { count: 'exact', head: true }).eq('conference_id', confId)
      : null;

    const votesRes = supabase
      .from('votes')
      .select('*, committee_session:committee_sessions!inner(committees(abbreviation))')
      .eq('committee_sessions.committees.conference_id', confId)
      .order('created_at', { ascending: false });

    const [{ data: del }, countData, { data: voteRows, error: vErr }] = await Promise.all([delRes, countRes, votesRes]);
    if (vErr) {
      setError(vErr.message);
      setVotes([]);
      if (showSpinner) setLoading(false);
      return;
    }
    setVotes((voteRows as unknown as VoteRow[]) ?? []);
    setMyDelegateId(del?.id ?? null);
    if (countData && typeof countData.count === 'number') setTotalDelegates(countData.count);

    const ids = (voteRows ?? []).map((v) => v.id);
    const [recsAll, recsMine] = await Promise.all([
      ids.length > 0
        ? supabase.from('vote_records').select('vote_id, choice').in('vote_id', ids)
        : Promise.resolve({ data: [] as { vote_id: string; choice: 'FOR' | 'AGAINST' | 'ABSTAIN' }[] | null, error: null }),
      del?.id
        ? supabase.from('vote_records').select('*').eq('delegate_id', del.id)
        : Promise.resolve({ data: null as VoteRecord[] | null, error: null }),
    ]);

    const map: Record<string, Tally> = {};
    for (const r of (recsAll.data ?? []) as Array<{ vote_id: string; choice: 'FOR' | 'AGAINST' | 'ABSTAIN' }>) {
      const t = map[r.vote_id] ?? emptyTally();
      t[r.choice] += 1;
      map[r.vote_id] = t;
    }
    setTallies(map);

    const mine: Record<string, VoteRecord> = {};
    for (const r of recsMine.data ?? []) mine[r.vote_id] = r;
    setMyRecords(mine);
    setError(null);
    if (showSpinner) setLoading(false);
  }, [confId, totalDelegates]);

  useEffect(() => { load(true); }, [load]);

  // Live tally: poll while any vote is open so counts update as delegates vote.
  const hasOpenVote = votes.some((v) => v.status === 'OPEN');
  useEffect(() => {
    if (!hasOpenVote) return;
    const t = setInterval(() => { load(false); }, 5000);
    return () => clearInterval(t);
  }, [hasOpenVote, load]);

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
    await load(false);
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

  const openVotes = votes.filter((v) => v.status === 'OPEN');
  const closedVotes = votes.filter((v) => v.status === 'CLOSED');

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
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold">Open votes</h2>
          {hasOpenVote && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-success-700">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-500 opacity-75" aria-hidden />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success-600" aria-hidden />
              </span>
              Live tally
            </span>
          )}
        </div>
        {openVotes.length === 0 ? (
          <p className="text-sm text-navy-400">No votes are open right now. This page updates when your chair opens one.</p>
        ) : (
          openVotes.map((v) => (
            <VoteCard
              key={v.id}
              vote={v}
              tally={tallies[v.id] ?? emptyTally()}
              expected={totalDelegates}
              myRecord={myRecords[v.id]}
              canVote={Boolean(myDelegateId)}
              voting={voting === v.id}
              onCast={cast}
            />
          ))
        )}
      </section>

      {closedVotes.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Closed votes</h2>
          <ul className="space-y-2">
            {closedVotes.map((v) => (
              <li key={v.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-navy-900">{v.question}</p>
                    <p className="text-xs text-navy-400">{formatDateTime(v.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {myRecords[v.id] && <span className="badge bg-navy-100 text-navy-700">You voted {myRecords[v.id].choice.toLowerCase()}</span>}
                    <StatusBadge status={v.status} />
                  </div>
                </div>
                <TallyBreakdown tally={tallies[v.id] ?? emptyTally()} expected={null} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TallyBreakdown({ tally, expected }: { tally: Tally; expected: number | null }) {
  const cast = tally.FOR + tally.AGAINST + tally.ABSTAIN;
  const pct = expected && expected > 0 ? Math.min(100, Math.round((cast / expected) * 100)) : null;
  const tiles = [
    { key: 'FOR' as const, label: 'For', tile: 'bg-success-50', num: 'text-success-700' },
    { key: 'AGAINST' as const, label: 'Against', tile: 'bg-error-50', num: 'text-error-700' },
    { key: 'ABSTAIN' as const, label: 'Abstain', tile: 'bg-navy-50', num: 'text-navy-700' },
  ];
  return (
    <div className="mt-3" aria-live="polite">
      <div className="grid grid-cols-3 gap-2 text-center">
        {tiles.map((t) => (
          <div key={t.key} className={`rounded-md px-3 py-2 ${t.tile}`}>
            <p className={`text-2xl font-bold tabular-nums ${t.num}`}>{tally[t.key]}</p>
            <p className="text-xs text-navy-400">{t.label}</p>
          </div>
        ))}
      </div>
      {pct !== null && (
        <div className="mt-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-navy-100">
            <div className="h-full rounded-full bg-navy-600 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-right text-xs text-navy-400">{cast} of {expected} votes cast</p>
        </div>
      )}
    </div>
  );
}

function VoteCard({
  vote, tally, expected, myRecord, canVote, voting, onCast,
}: {
  vote: VoteRow;
  tally: Tally;
  expected: number | null;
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
            {vote.committee_session?.committees?.abbreviation ? ` · ${vote.committee_session.committees.abbreviation}` : ''}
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

      <TallyBreakdown tally={tally} expected={expected} />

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
