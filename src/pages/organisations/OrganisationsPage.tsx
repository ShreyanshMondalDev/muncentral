import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, Spinner, EmptyState, ErrorBanner, Field, SubmitButton, useSubmit } from '@/components/ui';
import { RoleBadge } from '@/components/badges';
import type { Organisation, OrganisationMembership } from '@/types/db';
import { Building2, Plus } from 'lucide-react';

export default function OrganisationsPage() {
  const { profile } = useAuth();
  const [orgs, setOrgs] = useState<Organisation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const load = async () => {
    setLoading(true);
    const { data, error: err } = await supabase
      .from('organisations')
      .select('*')
      .order('name');
    if (err) setError(err.message);
    else setOrgs(data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const create = useSubmit(
    async () => {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error('Sign in required.');
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'org';
      const { data: org, error: orgErr } = await supabase
        .from('organisations')
        .insert({
          name,
          description: description || null,
          slug: `${slug}-${Math.random().toString(36).slice(2, 6)}`,
          created_by: user.id,
        })
        .select()
        .single();
      if (orgErr) throw new Error(orgErr.message);
      const { error: memErr } = await supabase
        .from('organisation_memberships')
        .insert({ organisation_id: org.id, user_id: user.id, role: 'OWNER' });
      if (memErr) throw new Error(memErr.message);
      await supabase.rpc('log_audit', {
        p_action: 'ORG_CREATED',
        p_organisation_id: org.id,
        p_target_type: 'organisation',
        p_target_id: org.id,
      });
      setShowForm(false);
      setName('');
      setDescription('');
      await load();
    },
    () => {},
  );

  if (loading) return <Spinner label="Loading organisations…" />;

  return (
    <div>
      <PageHeader
        title="Organisations"
        subtitle="Workspaces for schools, clubs, and MUN organisations"
        actions={
          <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
            <Plus className="h-4 w-4" aria-hidden /> New organisation
          </button>
        }
      />
      <ErrorBanner message={error || create.error} />
      {showForm && (
        <form
          className="card mb-6 space-y-4 p-5"
          onSubmit={create.submit}
        >
          <Field label="Organisation name" required>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={80}
              placeholder="e.g. Ridgemont High School MUN"
            />
          </Field>
          <Field label="Description">
            <textarea
              className="input min-h-20"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
            />
          </Field>
          <SubmitButton loading={create.loading}>Create organisation</SubmitButton>
        </form>
      )}
      {orgs.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-10 w-10" />}
          title="No organisations yet"
          description="Create an organisation to manage delegations, conferences, and members for your school or club."
          action={<button className="btn-primary" onClick={() => setShowForm(true)}>Create one</button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orgs.map((o) => (
            <Link
              key={o.id}
              to={`/organisations/${o.id}`}
              className="card p-5 transition-shadow hover:shadow-lift"
            >
              <h2 className="font-serif text-lg font-semibold text-navy-900">{o.name}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-navy-500">{o.description || 'No description'}</p>
              <p className="mt-3 text-xs text-navy-400">/{o.slug}</p>
            </Link>
          ))}
        </div>
      )}
      {profile && (
        <p className="mt-6 text-xs text-navy-400">
          Signed in as {profile.display_name}. You are automatically owner of any organisation you create.
        </p>
      )}
      <MembershipHint />
    </div>
  );
}

function MembershipHint() {
  const [memberships, setMemberships] = useState<OrganisationMembership[]>([]);
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from('organisation_memberships')
        .select('*, organisations(name)')
        .eq('user_id', user.id);
      setMemberships((data as unknown as OrganisationMembership[]) ?? []);
    })();
  }, []);
  if (memberships.length === 0) return null;
  return (
    <div className="mt-8">
      <h2 className="mb-3 font-serif text-lg font-semibold">Your memberships</h2>
      <ul className="space-y-2">
        {memberships.map((m) => (
          <li key={m.id} className="card flex items-center justify-between p-3 text-sm">
            <span>{(m as unknown as { organisations?: { name: string } }).organisations?.name ?? 'Organisation'}</span>
            <RoleBadge role={m.role} />
          </li>
        ))}
      </ul>
    </div>
  );
}
