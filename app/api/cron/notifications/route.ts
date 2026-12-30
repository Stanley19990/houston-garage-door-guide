import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getNotificationProvider, notificationProviderStatus } from '@/lib/notification-provider'

export const dynamic = 'force-dynamic'

function authorized(request: Request, expected: string) {
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const a = Buffer.from(supplied)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  const secret = process.env.NOTIFICATION_CRON_SECRET
  if (!secret) return NextResponse.json({ ok: false, error: 'Notification worker is not configured.' }, { status: 503 })
  if (!authorized(request, secret)) return NextResponse.json({ ok: false, error: 'Unauthorized.' }, { status: 401 })
  const provider = getNotificationProvider()
  if (!provider) return NextResponse.json({ ok: false, processed: 0, provider: notificationProviderStatus(), error: 'Queue left unchanged; no notification was sent.' }, { status: 503 })
  return NextResponse.json({ ok: false, processed: 0, error: 'No provider worker adapter is available.' }, { status: 503 })
}
