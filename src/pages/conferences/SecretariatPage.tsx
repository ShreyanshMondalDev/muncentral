import { useCallback, useEffect, useState } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { PageHeader, Spinner, ErrorBanner } from '@/components/ui';
import { StatusBadge, formatDate, formatDateTime, roleLabel } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference } from '@/types/db';

interface OutletShape { conf: Conference; roles: ReturnType<typeof useConferenceRoles> }

interface OverviewRow {
  conference_id: string;
  delegations_count: number;
  delegates_count: number;
  committees_count: number;
  sessions_count: number;
  papers_pending: number;
  resolutions_pending: number;
  announcements_count: number;
  members_count: number;
}

interface PendingRow {
  id: string;
  title: string;
  topic?: string | null;
  status: string;
  created_at: string;
  committee?: { abbreviation: string } | null;
}

export default function SecretariatPage() {
  const { confId } = useParams<{ confId: string }>();
  const { conf } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [overview, setOverview] = useState<OverviewRow | null>(null);
  const [pendingPapers, setPendingPapers] = useState<PendingRow[]>([]);
  const [pendingResolutions, setPendingResolutions] = useState<PendingRow[]>([]);
  const [audit, setAudit] = useState<Array<{ id: string; action: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const [ov, pp, pr, au] = await Promise.all([
      supabase.from('v_secretariat_overview').select('*').eq('conference_id', confId).maybeSingle(),
      supabase.from('position_papers').select('id, topic, status, created_at, committee:committees(abbreviation)').eq('conference_id', confId).eq('status', 'SUBMITTED'),
      supabase.from('resolutions').select('id, title, status, created_at, committee:committees(abbreviation)').eq('conference_id', confId).eq('status', 'SUBMITTED'),
      supabase.from('audit_logs').select('id, action, created_at').eq('conference_id', confId).order('created_at', { ascending: false }).limit(15),
    ]);
    if (ov.error) setError(ov.error.message);
    setOverview((ov.data as unknown as OverviewRow) ?? null);
    setPendingPapers((pp.data as unknown as PendingRow[]) ?? []);
    setPendingResolutions((pr.data as unknown as PendingRow[]) ?? []);
    setAudit(au.data ?? []);
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  if (!roles.isSecretariat && !roles.isStaffOverride) {
    return <p className="text-sm text-navy-500">Only the secretariat can view this dashboard.</p>;
  }
  if (loading) return <Spinner label="Loading overview…" />;

  const stats = [
    ['Delegations', overview?.delegations_count ?? 0],
    ['Delegates', overview?.delegates_count ?? 0],
    ['Committees', overview?.committees_count ?? 0],
    ['Schedule items', overview?.sessions_count ?? 0],
    ['Members', overview?.members_count ?? 0],
    ['Announcements', overview?.announcements_count ?? 0],
  ] as const;

  return (
    <div className="space-y-8">
      <ErrorBanner message={error} />
      <section>
        <h2 className="mb-3 font-serif text-lg font-semibold">At a glance</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map(([label, value]) => (
            <div key={label} className="card p-4 text-center">
              <p className="text-2xl font-bold text-navy-900">{value}</p>
              <p className="text-xs text-navy-400">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 font-serif text-lg font-semibold">Position papers awaiting review ({pendingPapers.length})</h2>
          {pendingPapers.length === 0 ? (
            <p className="text-sm text-navy-400">Nothing waiting.</p>
          ) : (
            <ul className="space-y-2">
              {pendingPapers.map((p) => (
                <li key={p.id} className="card flex items-center justify-between p-3 text-sm">
                  <span>{p.topic || 'Untitled'}</span>
                  <span className="text-xs text-navy-400">{p.committee?.abbreviation ?? ''} · {formatDateTime(p.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="mb-3 font-serif text-lg font-semibold">Resolutions awaiting review ({pendingResolutions.length})</h2>
          {pendingResolutions.length === 0 ? (
            <p className="text-sm text-navy-400">Nothing waiting.</p>
          ) : (
            <ul className="space-y-2">
              {pendingResolutions.map((r) => (
                <li key={r.id} className="card flex items-center justify-between p-3 text-sm">
                  <span>{r.title}</span>
                  <span className="text-xs text-navy-400">{r.committee?.abbreviation ?? ''}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-serif text-lg font-semibold">Recent administrative activity</h2>
        {audit.length === 0 ? (
          <p className="text-sm text-navy-400">No audit events yet.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {audit.map((a) => (
              <li key={a.id} className="flex justify-between border-b border-navy-50 py-1.5">
                <span className="font-mono text-xs text-navy-600">{a.action}</span>
                <span className="text-xs text-navy-400">{formatDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
