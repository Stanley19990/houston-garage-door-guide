import { createClient } from '@supabase/supabase-js'

/**
 * Server-only Supabase client.
 * Uses the service_role key, so it must never be imported from a client component.
 * The public `leads` table has RLS enabled with no policies: only this key can read/write it.
 */
export function supabaseAdmin() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    throw new Error('Supabase server credentials are not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).')
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
