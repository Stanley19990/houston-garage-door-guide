import { NextResponse } from 'next/server'
import { getContractorIdentity } from '@/lib/contractor-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const REASONS = ['duplicate', 'invalid_contact', 'outside_service_area', 'service_mismatch', 'other'] as const

export async function POST(request: Request) {
  const identity = await getContractorIdentity()
  if (!identity) return NextResponse.json({ ok: false, error: 'Sign in again to continue.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const assignmentId = typeof body?.assignment_id === 'string' ? body.assignment_id : ''
  const reason = typeof body?.reason === 'string' && (REASONS as readonly string[]).includes(body.reason) ? body.reason : ''
  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 3000) : ''
  if (!assignmentId || !reason || description.length < 10) return NextResponse.json({ ok: false, error: 'Choose a dispute reason and provide at least 10 characters of detail.' }, { status: 400 })
  const admin = supabaseAdmin()
  const { data: assignment, error: lookupError } = await admin.from('lead_assignments').select('id, lead_id, contractor_id, status').eq('id', assignmentId).maybeSingle()
  if (lookupError || !assignment) return NextResponse.json({ ok: false, error: 'Assignment not found.' }, { status: lookupError ? 503 : 404 })
  if (assignment.contractor_id !== identity.contractorId) return NextResponse.json({ ok: false, error: 'This assignment belongs to another company.' }, { status: 403 })
  if (assignment.status !== 'accepted') return NextResponse.json({ ok: false, error: 'Only accepted leads can be disputed.' }, { status: 409 })
  const { error } = await admin.rpc('contractor_open_dispute', { p_assignment_id: assignmentId, p_auth_user_id: identity.userId, p_reason: reason, p_description: description })
  if (error) {
    if (error.code === '23505') return NextResponse.json({ ok: false, error: 'Your company already has an open dispute for this lead.' }, { status: 409 })
    console.error('contractor dispute submission failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not submit this dispute.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true }, { status: 201 })
}
