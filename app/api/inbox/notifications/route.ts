import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { notificationProviderStatus } from '@/lib/notification-provider'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function GET() {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { data, error } = await supabaseAdmin().from('notification_jobs')
    .select('id, lead_id, assignment_id, contractor_id, recipient, channel, notification_type, provider, status, attempt_count, max_attempts, next_attempt_at, last_error, created_at, contractors(company_name)')
    .order('created_at', { ascending: false }).limit(250)
  if (error) return NextResponse.json({ ok: false, error: 'Notification queue is not available until the multi-contractor migration is applied.' }, { status: 503 })
  return NextResponse.json({ ok: true, jobs: data ?? [], provider: notificationProviderStatus() })
}
