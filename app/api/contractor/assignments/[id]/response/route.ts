import { NextResponse } from 'next/server'
import { getContractorIdentity } from '@/lib/contractor-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await getContractorIdentity()
  if (!identity) return NextResponse.json({ ok: false, error: 'Sign in again to continue.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const response = body?.response === 'accepted' || body?.response === 'rejected' ? body.response : ''
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  if (!response || (response === 'rejected' && reason.length < 3)) return NextResponse.json({ ok: false, error: 'Choose accept or decline and include a reason when declining.' }, { status: 400 })
  const admin = supabaseAdmin()
  const { data: assignment, error: lookupError } = await admin.from('lead_assignments').select('id, contractor_id').eq('id', id).maybeSingle()
  if (lookupError || !assignment) return NextResponse.json({ ok: false, error: 'Assignment not found.' }, { status: lookupError ? 503 : 404 })
  if (assignment.contractor_id !== identity.contractorId) return NextResponse.json({ ok: false, error: 'This assignment belongs to another company.' }, { status: 403 })
  const { error } = await admin.rpc('record_assignment_response', { p_assignment_id: id, p_response: response, p_rejection_reason: reason || null, p_performed_by: identity.userId })
  if (error) {
    console.error('contractor assignment response failed:', error.message)
    return NextResponse.json({ ok: false, error: 'This assignment no longer accepts a response.' }, { status: 409 })
  }
  return NextResponse.json({ ok: true })
}
