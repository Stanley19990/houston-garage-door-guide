import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  if (!/^[0-9a-f-]{36}$/i.test(id) || typeof body?.recipient_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.recipient_id)) return NextResponse.json({ ok: false, error: 'Select a valid lead and contractor email.' }, { status: 400 })
  const { data, error } = await supabaseAdmin().rpc('queue_manual_lead_forward', { p_lead_id: id, p_recipient_id: body.recipient_id, p_idempotency_key: randomUUID() })
  if (error) {
    const consent = error.message.includes('lead_sharing_consent_required')
    return NextResponse.json({ ok: false, error: consent ? 'This homeowner did not consent to sharing their request with a provider, so it cannot be forwarded.' : 'Could not queue this forward. Check recipient status and try again.' }, { status: consent ? 403 : 400 })
  }
  return NextResponse.json({ ok: true, job_id: data, message: 'Forward queued. It is not marked sent until Resend confirms delivery.' }, { status: 202 })
}
