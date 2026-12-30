import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const STATUSES = ['new', 'contacted', 'quoted', 'sold', 'spam', 'qualifying', 'qualified', 'unassigned', 'assigned', 'in_progress', 'scheduled', 'serviced', 'completed', 'lost', 'cancelled', 'unqualified'] as const

export async function PATCH(request: Request) {
  if (!(await isInboxAuthed())) {
    return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const id = typeof body?.id === 'string' ? body.id : ''
  const status = typeof body?.status === 'string' ? body.status : ''
  const appointmentStatus = typeof body?.appointment_status === 'string' ? body.appointment_status : undefined
  const notes = typeof body?.notes === 'string' ? body.notes.slice(0, 5000) : undefined

  if (!id || (status && !(STATUSES as readonly string[]).includes(status)) || (appointmentStatus && !['pending', 'confirmed', 'declined'].includes(appointmentStatus))) {
    return NextResponse.json({ ok: false, error: 'Invalid update.' }, { status: 400 })
  }

  const updateNotes = typeof body?.notes === 'string'
  if (!status && !appointmentStatus && !updateNotes) return NextResponse.json({ ok: false, error: 'Nothing to update.' }, { status: 400 })
  const { error } = await supabaseAdmin().rpc('update_lead_operations', {
    p_lead_id: id,
    p_status: status || null,
    p_appointment_status: appointmentStatus ?? null,
    p_notes: notes ?? null,
    p_update_notes: updateNotes,
  })
  if (error) {
    const legacyStatuses = ['new', 'contacted', 'quoted', 'sold', 'spam']
    if ((error.code === '42883' || error.message.includes('update_lead_operations')) && (!status || legacyStatuses.includes(status))) {
      const legacyUpdate: Record<string, string | null> = {}
      if (status) legacyUpdate.status = status
      if (appointmentStatus) legacyUpdate.appointment_status = appointmentStatus
      if (updateNotes) legacyUpdate.notes = notes ?? null
      const { error: legacyError } = await supabaseAdmin().from('leads').update(legacyUpdate).eq('id', id)
      if (!legacyError) return NextResponse.json({ ok: true })
    }
    console.error('lead status update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Update failed.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
