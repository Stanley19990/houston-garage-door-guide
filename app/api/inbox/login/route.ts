import { NextResponse } from 'next/server'
import { checkInboxPassword, createInboxToken, INBOX_COOKIE, INBOX_COOKIE_MAX_AGE } from '@/lib/inbox-auth'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!checkInboxPassword(password)) {
    return NextResponse.json({ ok: false, error: 'Incorrect password.' }, { status: 401 })
  }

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
