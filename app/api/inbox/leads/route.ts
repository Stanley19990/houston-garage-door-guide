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

  if (!id || !(STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ ok: false, error: 'Invalid update.' }, { status: 400 })
  }

  const { error } = await supabaseAdmin().from('leads').update({ status }).eq('id', id)
  if (error) {
    console.error('lead status update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Update failed.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
