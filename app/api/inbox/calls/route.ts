import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const CALL_RESULTS = ['answered', 'voicemail', 'no_answer', 'wrong_number', 'callback_requested', 'accepted', 'rejected', 'other'] as const

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const leadId = typeof body?.lead_id === 'string' ? body.lead_id : ''
  const assignmentId = typeof body?.assignment_id === 'string' ? body.assignment_id : null
  const result = typeof body?.call_result === 'string' ? body.call_result : ''
  const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  if (!validId(leadId) || (assignmentId && !validId(assignmentId)) || !(CALL_RESULTS as readonly string[]).includes(result)) {
    return NextResponse.json({ ok: false, error: 'Choose a valid lead and call result.' }, { status: 400 })
  }
  const followUp = typeof body.follow_up_at === 'string' && body.follow_up_at ? new Date(body.follow_up_at) : null
  if (followUp && Number.isNaN(followUp.getTime())) return NextResponse.json({ ok: false, error: 'Follow-up date is invalid.' }, { status: 400 })

  const admin = supabaseAdmin()
  const { data: lead, error: leadError } = await admin.from('leads').select('id').eq('id', leadId).maybeSingle()
  if (leadError || !lead) return NextResponse.json({ ok: false, error: leadError ? 'Call logging is not available until its migration is applied.' : 'Lead not found.' }, { status: leadError ? 503 : 404 })
  let contractorId: string | null = null
  if (assignmentId) {
    const { data: assignment } = await admin.from('lead_assignments').select('id, contractor_id').eq('id', assignmentId).eq('lead_id', leadId).maybeSingle()
    if (!assignment) return NextResponse.json({ ok: false, error: 'Assignment does not belong to this lead.' }, { status: 400 })
    contractorId = assignment.contractor_id
  }
  const person = typeof body.person_contacted === 'string' ? body.person_contacted.trim().slice(0, 160) : ''
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 4000) : ''
  const values = {
    lead_id: leadId,
    assignment_id: assignmentId,
    contractor_id: contractorId,
    person_contacted: person || null,
    call_result: result,
    lead_received: typeof body.lead_received === 'boolean' ? body.lead_received : null,
    contractor_accepts: typeof body.contractor_accepts === 'boolean' ? body.contractor_accepts : null,
    will_contact_homeowner: typeof body.will_contact_homeowner === 'boolean' ? body.will_contact_homeowner : null,
    follow_up_at: followUp?.toISOString() ?? null,
    notes: notes || null,
  }
  const { data, error } = await admin.from('lead_call_logs').insert(values).select('id').single()
  if (error) {
    console.error('contractor call log failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not save call details.' }, { status: 500 })
  }
  const { error: activityError } = await admin.from('lead_activity').insert({
    lead_id: leadId,
    assignment_id: assignmentId,
    contractor_id: contractorId,
    activity_type: 'contractor_called',
    description: `Operator call recorded: ${result.replaceAll('_', ' ')}.`,
    new_value: { call_log_id: data.id, person_contacted: person || null, lead_received: values.lead_received, contractor_accepts: values.contractor_accepts, will_contact_homeowner: values.will_contact_homeowner, follow_up_at: values.follow_up_at },
  })
  if (activityError) console.error('contractor call activity entry failed:', activityError.message)
  return NextResponse.json({ ok: true, id: data.id }, { status: 201 })
}
