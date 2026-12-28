import { NextResponse } from 'next/server'
import { checkInboxPassword, createInboxToken, INBOX_COOKIE, INBOX_COOKIE_MAX_AGE } from '@/lib/inbox-auth'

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
  const password = typeof body?.password === 'string' ? body.password : ''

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
  return response
}
