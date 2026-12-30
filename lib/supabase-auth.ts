import { createClient } from '@supabase/supabase-js'

export function supabaseAuth() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase contractor sign-in is not configured (SUPABASE_URL / SUPABASE_ANON_KEY).')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
}
