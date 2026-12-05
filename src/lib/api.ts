import { supabase } from '@/lib/supabase';

export async function requireUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('You must be signed in.');
  return data.user;
}

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'item';
}

export async function generateUniqueSlug(
  name: string,
  kind: 'org' | 'conf',
): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 5; i++) {
    const candidate = i === 0 ? base : `${base}-${i}`;
    const table = kind === 'org' ? 'organisations' : 'conferences';
    const { data } = await supabase
      .from(table)
      .select('id')
      .eq('slug', candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function logAudit(opts: {
  action: string;
  conference_id?: string | null;
  organisation_id?: string | null;
  target_type?: string | null;
  target_id?: string | null;
  details?: Record<string, unknown> | null;
}) {
  const { error } = await supabase.rpc('log_audit', {
    p_action: opts.action,
    p_conference_id: opts.conference_id ?? null,
    p_organisation_id: opts.organisation_id ?? null,
    p_target_type: opts.target_type ?? null,
    p_target_id: opts.target_id ?? null,
    p_details: opts.details ?? null,
  });
  if (error) console.error('audit log failed', error.message);
}

export function friendlyError(err: unknown): string {
  if (!err) return 'Something went wrong.';
  const msg = typeof err === 'object' && err !== null && 'message' in err
    ? String((err as { message: unknown }).message)
    : String(err);
  if (msg.includes('row-level security') || msg.includes('42501')) {
    return 'You do not have permission to do that.';
  }
  if (msg.includes('duplicate key')) {
    return 'That record already exists.';
  }
  return msg;
}
