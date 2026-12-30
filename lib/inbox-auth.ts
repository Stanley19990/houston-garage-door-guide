import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { supabaseAuth } from '@/lib/supabase-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const INBOX_COOKIE = 'hgd_inbox'
export const ADMIN_ACCESS_COOKIE = 'hgd_admin_access'
export const ADMIN_REFRESH_COOKIE = 'hgd_admin_refresh'
export const INBOX_COOKIE_MAX_AGE = 60 * 60 * 12 // 12 hours

function secret(): string {
  const value = process.env.LEAD_INBOX_SECRET
  if (!value) throw new Error('LEAD_INBOX_SECRET is not set.')
  return value
}

/** Token format: "<expiry-ms>.<hmac-sha256-hex>" */
export function createInboxToken(): string {
  const expires = Date.now() + INBOX_COOKIE_MAX_AGE * 1000
  const sig = crypto.createHmac('sha256', secret()).update(String(expires)).digest('hex')
  return `${expires}.${sig}`
}

export function verifyInboxToken(value: string | undefined): boolean {
  if (!value) return false
  const [expires, sig] = value.split('.')
  if (!expires || !sig) return false
  if (!/^\d+$/.test(expires) || Number(expires) < Date.now()) return false

  const expected = crypto.createHmac('sha256', secret()).update(expires).digest('hex')
  const given = Buffer.from(sig, 'utf8')
  const wanted = Buffer.from(expected, 'utf8')
  if (given.length !== wanted.length) return false
  return crypto.timingSafeEqual(given, wanted)
}

/** True when the current request carries a valid, unexpired inbox cookie. */
export async function isInboxAuthed(): Promise<boolean> {
  const store = await cookies()
  if (verifyInboxToken(store.get(INBOX_COOKIE)?.value)) return true
  const accessToken = store.get(ADMIN_ACCESS_COOKIE)?.value
  if (!accessToken) return false
  try {
    const { data: { user }, error } = await supabaseAuth().auth.getUser(accessToken)
    if (error || !user) return false
    const { data, error: membershipError } = await supabaseAdmin().from('admin_users').select('status').eq('auth_user_id', user.id).maybeSingle()
    return !membershipError && data?.status === 'active'
  } catch { return false }
}

/** Constant-time-ish password comparison (hash both sides so lengths do not leak). */
export function checkInboxPassword(input: string): boolean {
  const expected = process.env.LEAD_INBOX_PASSWORD
  if (!expected) return false
  const a = crypto.createHash('sha256').update(input).digest()
  const b = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(a, b) && input.length === expected.length
}
