import { createClient } from '@supabase/supabase-js';

// Read Supabase project credentials from Vite environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Verify that both credentials are present and not still set to example placeholder values
const isConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
);

if (!isConfigured) {
  console.info(
    'ℹ️  [Client Supabase] VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is not set. Client-side direct Supabase queries will operate in fallback mode.'
  );
}

/**
 * Shared client-side Supabase instance, or `null` when environment variables
 * are missing/unconfigured so callers can gracefully fall back to local/server behavior.
 */
export const supabase = isConfigured ? createClient(supabaseUrl, supabaseAnonKey) : null;
