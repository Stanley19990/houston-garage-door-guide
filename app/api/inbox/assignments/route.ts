import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const leadId = typeof body?.lead_id === 'string' ? body.lead_id : ''
  const contractorId = typeof body?.contractor_id === 'string' ? body.contractor_id : ''
  if (![leadId, contractorId].every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) {
    return NextResponse.json({ ok: false, error: 'Choose a valid lead and contractor.' }, { status: 400 })
  }

  const admin = supabaseAdmin()
  const { data: lead, error: leadError } = await admin.from('leads').select('id, urgency, qualification_status').eq('id', leadId).maybeSingle()
  if (leadError || !lead) return NextResponse.json({ ok: false, error: leadError ? 'Assignment migration is not available.' : 'Lead not found.' }, { status: leadError ? 503 : 404 })
  if (lead.qualification_status !== 'qualified') return NextResponse.json({ ok: false, error: 'Only qualified leads can be assigned.' }, { status: 409 })

  const responseMinutes: Record<string, number> = { Emergency: 5, 'As soon as possible': 15, 'Within this week': 60, 'Flexible scheduling': 240 }
  const fallbackMinutes = responseMinutes[lead.urgency] ?? 60
  const { data: settings } = await admin.from('platform_settings').select('value').eq('key', 'lead_response_targets_minutes').maybeSingle()
  const configured = Number(settings?.value?.[lead.urgency])
  const minutes = Number.isInteger(configured) && configured > 0 && configured <= 10080 ? configured : fallbackMinutes
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString()

  const { data: assignmentId, error } = await admin.rpc('assign_lead_exclusively', {
    p_lead_id: leadId,
    p_contractor_id: contractorId,
    p_assignment_type: 'manual',
    p_assigned_by: null,
    p_expires_at: expiresAt,
  })
  if (error) {
    console.error('manual contractor assignment failed:', error.message)
    const message = error.message.includes('lead_already_has_active_assignment')
      ? 'This lead already has an active contractor assignment. Cancel or resolve it before reassigning.'
      : error.message.includes('contractor_at_capacity')
        ? 'This contractor is currently at configured lead capacity.'
        : 'Could not assign this lead. Confirm the contractor is active, has a current agreed price, covers this ZIP and service, has capacity, and the migration is applied.'
    return NextResponse.json({ ok: false, error: message }, { status: 409 })
  }
  return NextResponse.json({ ok: true, assignment_id: assignmentId })
}
