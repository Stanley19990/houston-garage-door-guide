import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { notificationProviderStatus } from '@/lib/notification-provider'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ ok: false, error: 'Invalid notification job.' }, { status: 400 })
  const provider = notificationProviderStatus()
  const admin = supabaseAdmin()
  const { data: job, error: lookupError } = await admin.from('notification_jobs').select('id, status, attempt_count, max_attempts').eq('id', id).maybeSingle()
  if (lookupError || !job) return NextResponse.json({ ok: false, error: lookupError ? 'Notification queue is unavailable.' : 'Job not found.' }, { status: lookupError ? 503 : 404 })
  if (job.status === 'sent') return NextResponse.json({ ok: false, error: 'A sent notification cannot be retried.' }, { status: 409 })
  if (job.attempt_count >= job.max_attempts) return NextResponse.json({ ok: false, error: 'This job reached its retry limit. An operator must review it.' }, { status: 409 })
  const { error } = await admin.from('notification_jobs').update({ status: 'queued', next_attempt_at: new Date().toISOString(), last_error: null, locked_at: null, locked_by: null }).eq('id', id)
  if (error) return NextResponse.json({ ok: false, error: 'Could not requeue notification.' }, { status: 500 })
  return NextResponse.json({ ok: true, sent: false, message: provider.configured ? 'Requeued for the configured worker.' : 'Requeued, but no provider is configured; no message was sent.' })
}
