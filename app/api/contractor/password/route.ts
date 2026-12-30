import { NextResponse } from 'next/server'
import { CONTRACTOR_COOKIE, CONTRACTOR_COOKIE_MAX_AGE, CONTRACTOR_REFRESH_COOKIE, getContractorIdentity } from '@/lib/contractor-auth'
import { supabaseAuth } from '@/lib/supabase-auth'
import { cookies } from 'next/headers'

export async function POST(request: Request) {
  const identity = await getContractorIdentity()
  if (!identity) return NextResponse.json({ ok: false, error: 'Sign in again to continue.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < 12 || password.length > 128) return NextResponse.json({ ok: false, error: 'Use a password between 12 and 128 characters.' }, { status: 400 })
  const store = await cookies()
  const refreshToken = store.get(CONTRACTOR_REFRESH_COOKIE)?.value
  if (!refreshToken) return NextResponse.json({ ok: false, error: 'Sign in again before changing your password.' }, { status: 401 })
  const auth = supabaseAuth()
  const { data: sessionData, error: sessionError } = await auth.auth.setSession({ access_token: identity.accessToken, refresh_token: refreshToken })
  if (sessionError || !sessionData.session) return NextResponse.json({ ok: false, error: 'Session expired. Sign in again.' }, { status: 401 })
  const { error } = await auth.auth.updateUser({ password })
  if (error) return NextResponse.json({ ok: false, error: 'Could not update password. Choose a different password and retry.' }, { status: 400 })
  const response = NextResponse.json({ ok: true })
  response.cookies.set(CONTRACTOR_COOKIE, sessionData.session.access_token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: Math.min(CONTRACTOR_COOKIE_MAX_AGE, sessionData.session.expires_in) })
  response.cookies.set(CONTRACTOR_REFRESH_COOKIE, sessionData.session.refresh_token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 30 * 24 * 60 * 60 })
  return response
}
