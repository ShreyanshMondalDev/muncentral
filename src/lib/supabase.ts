import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL ?? import.meta.env.SUPABASE_URL;
const anonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? import.meta.env.SUPABASE_ANON_KEY;

// Keep the public landing page renderable if deployment secrets are missing.
// Authenticated Supabase features require the real values to be configured.
const configuredUrl = url || 'https://placeholder.supabase.co';
const configuredAnonKey = anonKey || 'placeholder-anon-key';

if (!url || !anonKey) {
  console.warn(
    'Supabase configuration missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable authentication.',
  );
}

export const supabase = createClient(configuredUrl, configuredAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
