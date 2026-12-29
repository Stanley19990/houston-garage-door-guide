import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const STATUSES = ['new', 'contacted', 'quoted', 'sold', 'spam'] as const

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

  const update: Record<string, string> = {}
  if (status) update.status = status
  if (appointmentStatus) update.appointment_status = appointmentStatus
  if (notes !== undefined) update.notes = notes
  if (!Object.keys(update).length) return NextResponse.json({ ok: false, error: 'Nothing to update.' }, { status: 400 })
  const { error } = await supabaseAdmin().from('leads').update(update).eq('id', id)
  if (error) {
    console.error('lead status update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Update failed.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
