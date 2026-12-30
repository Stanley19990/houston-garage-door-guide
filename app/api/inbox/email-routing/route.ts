import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { notificationProviderStatus } from '@/lib/notification-provider'
import { supabaseAdmin } from '@/lib/supabase-admin'

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

export async function GET() {
  if (!(await isInboxAuthed())) return fail('Sign in required.', 401)
  const admin = supabaseAdmin()
  const [{ data: recipients, error: recipientsError }, { data: jobs, error: jobsError }] = await Promise.all([
    admin.from('lead_email_recipients').select('id,label,email,recipient_type,is_active,created_at').order('recipient_type').order('label'),
    admin.from('lead_email_jobs').select('id,lead_id,recipient_label,recipient_email,recipient_type,email_type,status,attempt_count,last_error,created_at,provider_message_id,leads(name,job_type,zip)').order('created_at', { ascending: false }).limit(100),
  ])
  if (recipientsError || jobsError) return fail('Email routing is not available until the email routing migration is applied.', 503)
  return NextResponse.json({ ok: true, recipients: recipients ?? [], jobs: jobs ?? [], provider: notificationProviderStatus() })
}

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return fail('Sign in required.', 401)
  const body = await request.json().catch(() => null)
  const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 120) : ''
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 200) : ''
  const recipientType = body?.recipient_type
  if (label.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['team', 'contractor'].includes(recipientType)) return fail('Enter a label, valid email, and recipient type.')
  const { data, error } = await supabaseAdmin().from('lead_email_recipients').upsert({ label, email, recipient_type: recipientType, is_active: true }, { onConflict: 'recipient_type,email' }).select('id,label,email,recipient_type,is_active,created_at').single()
  if (error) return fail('Could not save this email recipient. Check the migration and try again.', 503)
  return NextResponse.json({ ok: true, recipient: data }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (!(await isInboxAuthed())) return fail('Sign in required.', 401)
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string' || typeof body?.is_active !== 'boolean') return fail('Invalid recipient update.')
  const admin = supabaseAdmin()
  if (body.is_active === false) {
    const { data: recipient } = await admin.from('lead_email_recipients').select('recipient_type').eq('id', body.id).maybeSingle()
    if (recipient?.recipient_type === 'team') {
      const { count } = await admin.from('lead_email_recipients').select('id', { count: 'exact', head: true }).eq('recipient_type', 'team').eq('is_active', true)
      if ((count ?? 0) <= 1) return fail('Keep at least one active team email recipient.')
    }
  }
  const { error } = await admin.from('lead_email_recipients').update({ is_active: body.is_active }).eq('id', body.id)
  if (error) return fail('Could not update this recipient.', 503)
  return NextResponse.json({ ok: true })
}
