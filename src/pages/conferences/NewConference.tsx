import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { PageHeader, Field, SubmitButton, ErrorBanner, useSubmit } from '@/components/ui';
import type { Organisation } from '@/types/db';

export default function NewConference() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [orgs, setOrgs] = useState<Organisation[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [orgId, setOrgId] = useState(params.get('org') ?? '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [visibility, setVisibility] = useState('PRIVATE');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('organisations').select('*').order('name');
      setOrgs(data ?? []);
    })();
  }, []);

  const submit = useSubmit(
    async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required.');
      if (startDate && endDate && endDate < startDate) {
        throw new Error('End date must be on or after the start date.');
      }
      const slug =
        name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') ||
        'conference';
      const { data: conf, error: confErr } = await supabase
        .from('conferences')
        .insert({
          name,
          description: description || null,
          organisation_id: orgId || null,
          start_date: startDate || null,
          end_date: endDate || null,
          location: location || null,
          timezone,
          visibility,
          created_by: user.id,
          slug: `${slug}-${Math.random().toString(36).slice(2, 6)}`,
        })
        .select()
        .single();
      if (confErr) throw new Error(confErr.message);
      const { error: memErr } = await supabase
        .from('conference_memberships')
        .insert({ conference_id: conf.id, user_id: user.id, role: 'SECRETARY_GENERAL' });
      if (memErr) throw new Error(memErr.message);
      const { error: setErr } = await supabase
        .from('conference_settings')
        .insert({ conference_id: conf.id });
      if (setErr) throw new Error(setErr.message);
      await supabase.rpc('log_audit', {
        p_action: 'CONFERENCE_CREATED',
        p_conference_id: conf.id,
        p_organisation_id: orgId || null,
        p_target_type: 'conference',
        p_target_id: conf.id,
      });
      navigate(`/conferences/${conf.id}`);
    },
    () => {},
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit.submit();
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="New conference" subtitle="Independent or under one of your organisations" />
      <ErrorBanner message={submit.error} />
      <form className="card space-y-4 p-6" onSubmit={onSubmit}>
        <Field label="Conference name" required>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={120} placeholder="e.g. RidgemontMUN 2026" />
        </Field>
        <Field label="Description">
          <textarea className="input min-h-24" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        </Field>
        <Field label="Organisation" hint="Leave as “Independent” to run the conference without an organisation.">
          <select className="input" value={orgId} onChange={(e) => setOrgId(e.target.value)}>
            <option value="">Independent</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date">
            <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="End date">
            <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location">
            <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, venue" />
          </Field>
          <Field label="Timezone">
            <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </Field>
        </div>
        <Field label="Visibility" hint="Public conferences appear to signed-in users once published. Private ones only to members.">
          <select className="input" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
            <option value="PRIVATE">Private</option>
            <option value="PUBLIC">Public</option>
          </select>
        </Field>
        <SubmitButton loading={submit.loading}>Create conference</SubmitButton>
      </form>
    </div>
  );
}
