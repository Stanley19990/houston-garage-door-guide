import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAuth } from '@/lib/supabase-auth'

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in again to continue.' }, { status: 401 })
  const store = await cookies()
  const accessToken = store.get(ADMIN_ACCESS_COOKIE)?.value
  const refreshToken = store.get(ADMIN_REFRESH_COOKIE)?.value
  if (!accessToken || !refreshToken) return NextResponse.json({ ok: false, error: 'Password changes are available after signing in with an individual admin account.' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < 12 || password.length > 128) return NextResponse.json({ ok: false, error: 'Use a password between 12 and 128 characters.' }, { status: 400 })
  const auth = supabaseAuth()
  const { data, error: sessionError } = await auth.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
  if (sessionError || !data.session) return NextResponse.json({ ok: false, error: 'Session expired. Sign in again.' }, { status: 401 })
  const { error } = await auth.auth.updateUser({ password })
  if (error) return NextResponse.json({ ok: false, error: 'Could not update password.' }, { status: 400 })
  const response = NextResponse.json({ ok: true })
  response.cookies.set(ADMIN_ACCESS_COOKIE, data.session.access_token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: Math.min(60 * 60, data.session.expires_in) })
  response.cookies.set(ADMIN_REFRESH_COOKIE, data.session.refresh_token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 30 * 24 * 60 * 60 })
  return response
}
