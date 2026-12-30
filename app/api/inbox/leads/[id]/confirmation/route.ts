import { randomBytes, createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ ok: false, error: 'Invalid lead.' }, { status: 400 })
  const token = randomBytes(32).toString('hex')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const { error } = await supabaseAdmin().rpc('issue_homeowner_confirmation', {
    p_lead_id: id,
    p_token_hash: tokenHash,
    p_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString(),
  })
  if (error) {
    console.error('homeowner confirmation link creation failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Only a serviced lead with an accepted contractor can receive a completion link.' }, { status: 409 })
  }
  return NextResponse.json({ ok: true, path: `/confirm-service#${token}`, expires_in_days: 30 })
}
