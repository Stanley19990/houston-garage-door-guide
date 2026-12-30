import { NextResponse } from 'next/server'
import { CONTRACTOR_COOKIE, CONTRACTOR_COOKIE_MAX_AGE, CONTRACTOR_REFRESH_COOKIE } from '@/lib/contractor-auth'
import { supabaseAuth } from '@/lib/supabase-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const attempts = new Map<string, { count: number; reset: number }>()

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  const entry = attempts.get(ip)
  if (entry && entry.reset > now && entry.count >= 8) return NextResponse.json({ ok: false, error: 'Too many sign-in attempts. Try again later.' }, { status: 429 })
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 256) return NextResponse.json({ ok: false, error: 'Enter your account email and password.' }, { status: 400 })
  const auth = supabaseAuth()
  const { data, error } = await auth.auth.signInWithPassword({ email, password })
  if (error || !data.user || !data.session) {
    if (!entry || entry.reset <= now) attempts.set(ip, { count: 1, reset: now + 15 * 60_000 })
    else entry.count += 1
    return NextResponse.json({ ok: false, error: 'Sign-in failed. Check your details or contact the company administrator.' }, { status: 401 })
  }
  const { data: membership, error: membershipError } = await supabaseAdmin()
    .from('contractor_users').select('status, contractors(status)').eq('auth_user_id', data.user.id).maybeSingle()
  const contractor = Array.isArray(membership?.contractors) ? membership.contractors[0] : membership?.contractors
  if (membershipError || membership?.status !== 'active' || contractor?.status !== 'active') {
    await auth.auth.signOut({ scope: 'local' })
    return NextResponse.json({ ok: false, error: 'This account is not currently enabled for the contractor portal.' }, { status: 403 })
  }
  attempts.delete(ip)
  const response = NextResponse.json({ ok: true })
  response.cookies.set(CONTRACTOR_COOKIE, data.session.access_token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/',
    maxAge: Math.min(CONTRACTOR_COOKIE_MAX_AGE, data.session.expires_in),
  })
  response.cookies.set(CONTRACTOR_REFRESH_COOKIE, data.session.refresh_token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 30 * 24 * 60 * 60,
  })
  return response
}
