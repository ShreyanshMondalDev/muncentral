import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import {
  PageHeader, Field, SubmitButton, ErrorBanner, useSubmit, Spinner, EmptyState,
} from '@/components/ui';
import { StatusBadge } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import { useOutletContext } from 'react-router-dom';
import type { Conference, Delegation, Delegate, Committee } from '@/types/db';
import { Download, Upload, Plus, Trash2 } from 'lucide-react';

interface OutletShape { conf: Conference; roles: ReturnType<typeof useConferenceRoles> }

type DelegationWithDelegates = Delegation & { delegates: Delegate[] };

function parseCsv(text: string): { full_name: string; country_name: string; email: string }[] {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const nameIdx = header.indexOf('name') >= 0 ? header.indexOf('name') : 0;
  const countryIdx = header.indexOf('country');
  const emailIdx = header.indexOf('email');
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    return {
      full_name: cols[nameIdx] ?? '',
      country_name: countryIdx >= 0 ? cols[countryIdx] ?? '' : '',
      email: emailIdx >= 0 ? cols[emailIdx] ?? '' : '',
    };
  }).filter((d) => d.full_name);
}

export default function DelegationsPage() {
  const { confId } = useParams<{ confId: string }>();
  const { conf } = (useOutletContext<OutletShape | undefined>() ?? {}) as Partial<OutletShape>;
  const roles = useConferenceRoles(confId);
  const [delegations, setDelegations] = useState<DelegationWithDelegates[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newDel, setNewDel] = useState({ name: '', registration_status: 'PENDING' });
  const [newDelegate, setNewDelegate] = useState<Record<string, { full_name: string; country_name: string; country_flag: string; email: string; committee_id: string }>>({});
  const [csvText, setCsvText] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!confId) return;
    setLoading(true);
    const [delRes, comRes] = await Promise.all([
      supabase.from('delegations').select('*, delegates(*)').eq('conference_id', confId).order('created_at'),
      supabase.from('committees').select('*').eq('conference_id', confId).order('display_order'),
    ]);
    if (delRes.error) setError(delRes.error.message);
    setDelegations((delRes.data as unknown as DelegationWithDelegates[]) ?? []);
    setCommittees(comRes.data ?? []);
    setLoading(false);
  }, [confId]);

  useEffect(() => { load(); }, [load]);

  const canManage = roles.isSecretariat || roles.isStaffOverride || roles.isDelegate;

  const addDelegation = useSubmit(async () => {
    if (!confId) return;
    const { error: err } = await supabase.from('delegations').insert({
      conference_id: confId,
      name: newDel.name,
      registration_status: newDel.registration_status,
    });
    if (err) throw new Error(err.message);
    setNewDel({ name: '', registration_status: 'PENDING' });
    await load();
  });

  const addDelegate = async (delegationId: string) => {
    const draft = newDelegate[delegationId];
    if (!draft?.full_name) return;
    const { data: createdDelegate, error: err } = await supabase.from('delegates').insert({
      delegation_id: delegationId,
      conference_id: confId,
      full_name: draft.full_name,
      country_name: draft.country_name || null,
      country_flag: draft.country_flag || null,
      email: draft.email.trim().toLowerCase() || null,
      committee_id: draft.committee_id || null,
    }).select('id').single();
    if (err) {
      setError(
        err.message.includes('uq_delegates_country_allocation')
          ? 'That country is already taken in that committee.'
          : err.message,
      );
    } else {
      setNewDelegate((d) => ({ ...d, [delegationId]: { full_name: '', country_name: '', country_flag: '', email: '', committee_id: '' } }));
      if (draft.email.trim()) {
        const { error: inviteError } = await supabase.functions.invoke('invite-delegate', { body: { delegate_id: createdDelegate.id } });
        if (inviteError) setError(`Delegate added, but invitation failed: ${inviteError.message}`);
      }
      await load();
    }
  };

  const removeDelegate = async (id: string) => {
    if (!window.confirm('Remove this delegate?')) return;
    const { error: err } = await supabase.from('delegates').delete().eq('id', id);
    if (err) setError(err.message);
    else await load();
  };

  const setDelegationStatus = async (id: string, status: string) => {
    const { error: err } = await supabase.from('delegations').update({ registration_status: status }).eq('id', id);
    if (err) setError(err.message);
    else await load();
  };

  const importCsv = async (delegationId: string) => {
    const rows = parseCsv(csvText[delegationId] ?? '');
    if (rows.length === 0) {
      setError('CSV needs a header row (name, country, email) and at least one data row.');
      return;
    }
    const { error: err } = await supabase.from('delegates').insert(
      rows.map((r) => ({
        delegation_id: delegationId,
        conference_id: confId,
        full_name: r.full_name,
        country_name: r.country_name || null,
        email: r.email || null,
      })),
    );
    if (err) {
      setError(
        err.message.includes('uq_delegates_country_allocation')
          ? 'Import failed: a country in the file is already allocated in that committee.'
          : err.message,
      );
    } else {
      setCsvText((c) => ({ ...c, [delegationId]: '' }));
      await load();
    }
  };

  const exportCsv = (delegation: DelegationWithDelegates) => {
    const lines = ['name,country,committee,email'];
    for (const d of delegation.delegates) {
      const committee = committees.find((c) => c.id === d.committee_id)?.abbreviation ?? '';
      lines.push([d.full_name, d.country_name ?? '', committee, d.email ?? ''].join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${delegation.name.replace(/\s+/g, '-').toLowerCase()}-delegates.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <Spinner label="Loading delegations…" />;

  return (
    <div className="space-y-8">
      <ErrorBanner message={error} />
      {delegations.length === 0 ? (
        <EmptyState
          title="No delegations yet"
          description="Add a delegation (a school, club, or country group) and then add its delegates with country allocations."
        />
      ) : (
        delegations.map((del) => (
          <section key={del.id} className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold">{del.name}</h2>
              <div className="flex items-center gap-2">
                {canManage ? (
                  <select
                    className="input max-w-40"
                    value={del.registration_status}
                    onChange={(e) => setDelegationStatus(del.id, e.target.value)}
                  >
                    {['PENDING', 'APPROVED', 'WAITLISTED', 'DECLINED', 'CANCELLED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  <StatusBadge status={del.registration_status} />
                )}
                <button className="btn-ghost btn-sm" onClick={() => exportCsv(del)} title="Export CSV">
                  <Download className="h-4 w-4" aria-hidden /> CSV
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Delegate</th><th>Country</th><th>Committee</th><th /></tr></thead>
                <tbody>
                  {(del.delegates ?? []).map((d) => (
                    <tr key={d.id}>
                      <td>{d.full_name}</td>
                      <td>{d.country_flag ? `${d.country_flag} ` : ''}{d.country_name ?? '—'}</td>
                      <td>{committees.find((c) => c.id === d.committee_id)?.abbreviation ?? '—'}</td>
                      <td className="text-right">
                        {canManage && (
                          <button className="btn-ghost btn-sm" onClick={() => removeDelegate(d.id)} aria-label="Remove delegate">
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {(del.delegates ?? []).length === 0 && (
                    <tr><td colSpan={4} className="text-navy-400">No delegates yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {canManage && (
              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => { e.preventDefault(); addDelegate(del.id); }}
                >
                  <input
                    className="input max-w-44"
                    placeholder="Delegate name"
                    required
                    value={newDelegate[del.id]?.full_name ?? ''}
                    onChange={(e) => setNewDelegate((d) => ({ ...d, [del.id]: { ...d[del.id], full_name: e.target.value } }))}
                  />
                  <input
                    className="input max-w-40"
                    placeholder="Country flag (emoji)"
                    value={newDelegate[del.id]?.country_flag ?? ''}
                    onChange={(e) => setNewDelegate((d) => ({ ...d, [del.id]: { ...d[del.id], country_flag: e.target.value } }))}
                  />
                  <input
                    className="input max-w-40"
                    placeholder="Country"
                    value={newDelegate[del.id]?.country_name ?? ''}
                    onChange={(e) => setNewDelegate((d) => ({ ...d, [del.id]: { ...d[del.id], country_name: e.target.value } }))}
                  />
                  <input
                    type="email"
                    className="input max-w-48"
                    placeholder="Email for sign-up invite"
                    value={newDelegate[del.id]?.email ?? ''}
                    onChange={(e) => setNewDelegate((d) => ({ ...d, [del.id]: { ...d[del.id], email: e.target.value } }))}
                  />
                  <select
                    className="input max-w-40"
                    value={newDelegate[del.id]?.committee_id ?? ''}
                    onChange={(e) => setNewDelegate((d) => ({ ...d, [del.id]: { ...d[del.id], committee_id: e.target.value } }))}
                  >
                    <option value="">No committee</option>
                    {committees.map((c) => (
                      <option key={c.id} value={c.id}>{c.abbreviation}</option>
                    ))}
                  </select>
                  <button className="btn-secondary btn-sm"><Plus className="h-4 w-4" aria-hidden /> Add</button>
                </form>

                <div>
                  <Field label="Import delegates (CSV: name, country, email)">
                    <textarea
                      className="input min-h-16 font-mono text-xs"
                      placeholder={'name,country,email\nAda Lovelace,Estonia,ada@example.com'}
                      value={csvText[del.id] ?? ''}
                      onChange={(e) => setCsvText((c) => ({ ...c, [del.id]: e.target.value }))}
                    />
                  </Field>
                  <button className="btn-ghost btn-sm mt-1" onClick={() => importCsv(del.id)}>
                    <Upload className="h-4 w-4" aria-hidden /> Import
                  </button>
                </div>
              </div>
            )}
          </section>
        ))
      )}

      {canManage && (
        <section>
          <h2 className="mb-3 font-serif text-lg font-semibold">Add delegation</h2>
          <form className="card flex flex-wrap items-end gap-4 p-5" onSubmit={(e) => { e.preventDefault(); addDelegation.submit(); }}>
            <div className="flex-1 min-w-48">
              <Field label="Delegation name" required>
                <input className="input" value={newDel.name} onChange={(e) => setNewDel((d) => ({ ...d, name: e.target.value }))} required placeholder="e.g. Ridgemont High School" />
              </Field>
            </div>
            <Field label="Registration status">
              <select className="input" value={newDel.registration_status} onChange={(e) => setNewDel((d) => ({ ...d, registration_status: e.target.value }))}>
                {['PENDING', 'APPROVED', 'WAITLISTED'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <SubmitButton loading={addDelegation.loading}>Create</SubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
