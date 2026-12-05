import { useOutletContext } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Field, SubmitButton, ErrorBanner, useSubmit, Spinner } from '@/components/ui';
import type { Conference, ConferenceSettings } from '@/types/db';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';

interface OutletShape {
  conf: Conference;
  settings: ConferenceSettings | null;
  roles: ReturnType<typeof useConferenceRoles>;
}

export default function ConferenceSettingsPage() {
  const { conf, settings, roles } = useOutletContext<OutletShape>();
  const [form, setForm] = useState<Partial<ConferenceSettings>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings?.conference_id]);

  if (!roles.isSecretariat) {
    return <p className="text-sm text-navy-500">Only the secretariat can change conference settings.</p>;
  }
  if (!settings) return <Spinner label="Loading settings…" />;

  const set = <K extends keyof ConferenceSettings>(key: K, value: ConferenceSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = useSubmit(async () => {
    if (!conf) return;
    const { error } = await supabase
      .from('conference_settings')
      .update({
        ruleset_name: form.ruleset_name,
        ruleset_version: form.ruleset_version,
        speaking_time_seconds: form.speaking_time_seconds,
        registration_enabled: form.registration_enabled,
        position_papers_enabled: form.position_papers_enabled,
        resolutions_enabled: form.resolutions_enabled,
        amendments_enabled: form.amendments_enabled,
        voting_enabled: form.voting_enabled,
      })
      .eq('conference_id', conf.id);
    if (error) throw new Error(error.message);
    await supabase.rpc('log_audit', {
      p_action: 'CONFERENCE_SETTINGS_UPDATED',
      p_conference_id: conf.id,
      p_target_type: 'conference_settings',
      p_target_id: conf.id,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  });

  const toggle = (key: keyof ConferenceSettings, label: string) => (
    <label className="flex items-center justify-between rounded-md border border-navy-100 px-4 py-3 text-sm">
      <span>{label}</span>
      <input
        type="checkbox"
        className="h-4 w-4 accent-navy-700"
        checked={Boolean(form[key])}
        onChange={(e) => set(key, e.target.checked as never)}
      />
    </label>
  );

  return (
    <div className="max-w-2xl space-y-6">
      <ErrorBanner message={save.error} />
      {saved && <p className="text-sm text-success-700">Settings saved.</p>}
      <form className="card space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); save.submit(); }}>
        <h2 className="font-serif text-lg font-semibold">Rules of procedure</h2>
        <Field label="Ruleset name" required>
          <input className="input" value={form.ruleset_name ?? ''} onChange={(e) => set('ruleset_name', e.target.value)} required />
        </Field>
        <Field label="Ruleset version" required>
          <input className="input" value={form.ruleset_version ?? ''} onChange={(e) => set('ruleset_version', e.target.value)} required />
        </Field>
        <Field label="Default speaking time (seconds)" required hint="Used by the committee speakers list timer. Between 10 and 600.">
          <input
            type="number"
            className="input"
            min={10}
            max={600}
            value={form.speaking_time_seconds ?? 60}
            onChange={(e) => set('speaking_time_seconds', Number(e.target.value))}
            required
          />
        </Field>
        <h2 className="pt-2 font-serif text-lg font-semibold">Feature toggles</h2>
        <div className="space-y-2">
          {toggle('registration_enabled', 'Registration open')}
          {toggle('position_papers_enabled', 'Position papers')}
          {toggle('resolutions_enabled', 'Resolutions')}
          {toggle('amendments_enabled', 'Amendments')}
          {toggle('voting_enabled', 'Voting')}
        </div>
        <SubmitButton loading={save.loading}>Save settings</SubmitButton>
      </form>
    </div>
  );
}
