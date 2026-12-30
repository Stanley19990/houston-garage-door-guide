import { NextResponse } from 'next/server'
import { checkInboxPassword, createInboxToken, INBOX_COOKIE, INBOX_COOKIE_MAX_AGE, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from '@/lib/inbox-auth'
import { supabaseAuth } from '@/lib/supabase-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const attempts = new Map<string, { count: number; reset: number }>()
const WINDOW_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  const entry = attempts.get(ip)
  if (entry && entry.reset > now && entry.count >= MAX_ATTEMPTS) {
    return NextResponse.json({ ok: false, error: 'Too many sign-in attempts. Try again in a few minutes.' }, { status: 429 })
  }
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  if (email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 256) return NextResponse.json({ ok: false, error: 'Enter your administrator email and password.' }, { status: 400 })
    const auth = supabaseAuth()
    const { data, error } = await auth.auth.signInWithPassword({ email, password })
    if (error || !data.user || !data.session) {
      if (!entry || entry.reset <= now) attempts.set(ip, { count: 1, reset: now + WINDOW_MS })
      else entry.count += 1
      return NextResponse.json({ ok: false, error: 'Sign-in failed. Check your details or use the shared recovery login.' }, { status: 401 })
    }
    const { data: membership, error: membershipError } = await supabaseAdmin().from('admin_users').select('status').eq('auth_user_id', data.user.id).maybeSingle()
    if (membershipError || membership?.status !== 'active') return NextResponse.json({ ok: false, error: 'This account is not enabled for administrator access.' }, { status: 403 })
    attempts.delete(ip)
    const response = NextResponse.json({ ok: true })
    response.cookies.set(ADMIN_ACCESS_COOKIE, data.session.access_token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: Math.min(60 * 60, data.session.expires_in) })
    response.cookies.set(ADMIN_REFRESH_COOKIE, data.session.refresh_token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 30 * 24 * 60 * 60 })
    response.cookies.set(INBOX_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 })
    return response
  }

  if (!checkInboxPassword(password)) {
    if (!entry || entry.reset <= now) attempts.set(ip, { count: 1, reset: now + WINDOW_MS })
    else entry.count += 1
    return NextResponse.json({ ok: false, error: 'Incorrect password.' }, { status: 401 })
  }
  attempts.delete(ip)

  const response = NextResponse.json({ ok: true })
  response.cookies.set(INBOX_COOKIE, createInboxToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: INBOX_COOKIE_MAX_AGE,
  })
  response.cookies.set(ADMIN_ACCESS_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 })
  response.cookies.set(ADMIN_REFRESH_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 })
  return response
}
