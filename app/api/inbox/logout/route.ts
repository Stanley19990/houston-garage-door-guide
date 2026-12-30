import { NextResponse } from 'next/server'
import { INBOX_COOKIE, ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from '@/lib/inbox-auth'

export async function POST() {
  const response = NextResponse.json({ ok: true })
  response.cookies.set(INBOX_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  for (const name of [ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE]) response.cookies.set(name, '', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 })
  return response
}
