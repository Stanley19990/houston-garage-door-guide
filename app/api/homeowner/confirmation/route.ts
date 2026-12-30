import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const attempts = new Map<string, { count: number; reset: number }>()
const TOKEN = /^[0-9a-f]{64}$/i

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  const limit = attempts.get(ip)
  if (limit && limit.reset > now && limit.count >= 30) return NextResponse.json({ ok: false, error: 'Too many attempts. Try again later.' }, { status: 429, headers: { 'cache-control': 'no-store' } })
  const body = await request.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!TOKEN.test(token)) return NextResponse.json({ ok: false, error: 'This confirmation link is invalid or expired.' }, { status: 400, headers: { 'cache-control': 'no-store' } })
  const hash = createHash('sha256').update(token).digest('hex')
  const admin = supabaseAdmin()
  if (body?.action === 'inspect') {
    const { data, error } = await admin.from('leads').select('id, job_type, homeowner_confirmation_expires_at, status, homeowner_completion_status')
      .eq('homeowner_confirmation_token_hash', hash).gt('homeowner_confirmation_expires_at', new Date().toISOString())
      .eq('homeowner_completion_status', 'pending').maybeSingle()
    if (error || !data || !['serviced', 'completed'].includes(data.status)) return NextResponse.json({ ok: false, error: 'This confirmation link is invalid, expired, or already used.' }, { status: 404, headers: { 'cache-control': 'no-store' } })
    return NextResponse.json({ ok: true, service: data.job_type, expires_at: data.homeowner_confirmation_expires_at }, { headers: { 'cache-control': 'no-store' } })
  }
  if (body?.action !== 'submit') return NextResponse.json({ ok: false, error: 'Choose a confirmation response.' }, { status: 400, headers: { 'cache-control': 'no-store' } })
  const outcome = body?.outcome === 'confirmed' || body?.outcome === 'disputed' ? body.outcome : ''
  const feedback = typeof body?.feedback === 'string' ? body.feedback.trim().slice(0, 3000) : ''
  if (!outcome || (outcome === 'disputed' && feedback.length < 5)) return NextResponse.json({ ok: false, error: 'Add a short explanation when reporting an issue.' }, { status: 400, headers: { 'cache-control': 'no-store' } })
  const { data, error } = await admin.rpc('submit_homeowner_confirmation', { p_token_hash: hash, p_outcome: outcome, p_feedback: feedback || null })
  if (error) {
    const message = error.message.includes('completion_dispute_already_open') ? 'An operator is already reviewing this service request.' : 'This confirmation link is invalid, expired, or already used.'
    return NextResponse.json({ ok: false, error: message }, { status: 409, headers: { 'cache-control': 'no-store' } })
  }
  attempts.delete(ip)
  return NextResponse.json({ ok: true, outcome: data?.outcome }, { headers: { 'cache-control': 'no-store' } })
}
