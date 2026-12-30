import { NextResponse } from 'next/server'
import { getContractorIdentity } from '@/lib/contractor-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const STATUSES = ['contacted', 'in_progress', 'scheduled', 'serviced', 'completed'] as const

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await getContractorIdentity()
  if (!identity) return NextResponse.json({ ok: false, error: 'Sign in again to continue.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const status = typeof body?.status === 'string' && (STATUSES as readonly string[]).includes(body.status) ? body.status : ''
  const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 3000) : ''
  if (!status && !notes) return NextResponse.json({ ok: false, error: 'Provide a status or note.' }, { status: 400 })
  const { error } = await supabaseAdmin().rpc('contractor_update_assignment', {
    p_assignment_id: id,
    p_auth_user_id: identity.userId,
    p_status: status || null,
    p_notes: notes || null,
  })
  if (error) {
    console.error('contractor assignment update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not update this accepted lead. Check that it is still assigned to your company.' }, { status: 409 })
  }
  return NextResponse.json({ ok: true })
}
