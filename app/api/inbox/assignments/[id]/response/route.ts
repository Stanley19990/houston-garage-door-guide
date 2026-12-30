import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ ok: false, error: 'Invalid assignment.' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const response = body?.response === 'accepted' || body?.response === 'rejected' ? body.response : ''
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  if (!response || (response === 'rejected' && reason.length < 3)) return NextResponse.json({ ok: false, error: 'Choose accept or reject and provide a reason when rejecting.' }, { status: 400 })
  const { error } = await supabaseAdmin().rpc('record_assignment_response', {
    p_assignment_id: id,
    p_response: response,
    p_rejection_reason: reason || null,
    p_performed_by: null,
  })
  if (error) {
    console.error('assignment response recording failed:', error.message)
    const message = error.message.includes('assignment_not_awaiting_response')
      ? 'This assignment is no longer awaiting a response.'
      : 'Could not record the response. Confirm the migration is applied and review the assignment.'
    return NextResponse.json({ ok: false, error: message }, { status: 409 })
  }
  return NextResponse.json({ ok: true, response, billing_recorded_by_policy: response === 'accepted' })
}
