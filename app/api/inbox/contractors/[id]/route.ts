import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ ok: false, error: 'Invalid contractor.' }, { status: 400 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 })

  const patch: Record<string, unknown> = {}
  const textFields: Record<string, number> = { company_name: 180, legal_business_name: 180, contact_person: 160, email: 200, phone: 30, alternate_phone: 30, website: 300, business_address: 300, city: 100, state: 2, postal_code: 5, internal_notes: 5000 }
  for (const [key, max] of Object.entries(textFields)) if (typeof body[key] === 'string') patch[key] = body[key].trim().slice(0, max) || null
  if (body.status !== undefined) {
    if (!['active', 'inactive', 'suspended'].includes(body.status)) return NextResponse.json({ ok: false, error: 'Invalid contractor status.' }, { status: 400 })
    patch.status = body.status
  }
  if (body.assignment_status !== undefined) {
    if (!['enabled', 'paused'].includes(body.assignment_status)) return NextResponse.json({ ok: false, error: 'Invalid assignment setting.' }, { status: 400 })
    patch.assignment_status = body.assignment_status
  }
  if ((patch.status === 'inactive' || patch.status === 'suspended') && patch.assignment_status === undefined) patch.assignment_status = 'paused'
  for (const key of ['assignment_priority', 'lead_capacity']) if (body[key] !== undefined) {
    const value = Number(body[key])
    if (!Number.isInteger(value) || value < (key === 'lead_capacity' ? 1 : 0) || value > 1000) return NextResponse.json({ ok: false, error: `Invalid ${key.replace('_', ' ')}.` }, { status: 400 })
    patch[key] = value
  }
  if (body.billing_period !== undefined) {
    if (!['weekly', 'monthly'].includes(body.billing_period)) return NextResponse.json({ ok: false, error: 'Invalid billing period.' }, { status: 400 })
    patch.billing_period = body.billing_period
  }
  if (body.payment_terms_days !== undefined) {
    const days = Number(body.payment_terms_days)
    if (!Number.isInteger(days) || days < 1 || days > 90) return NextResponse.json({ ok: false, error: 'Payment terms must be from 1 to 90 days.' }, { status: 400 })
    patch.payment_terms_days = days
  }
  for (const key of ['notify_email', 'notify_sms']) if (body[key] !== undefined) {
    if (typeof body[key] !== 'boolean') return NextResponse.json({ ok: false, error: 'Notification preferences must be true or false.' }, { status: 400 })
    patch[key] = body[key]
  }
  if (!Object.keys(patch).length) return NextResponse.json({ ok: false, error: 'No supported fields to update.' }, { status: 400 })

  const admin = supabaseAdmin()
  const { data: current, error: currentError } = await admin.from('contractors').select('*').eq('id', id).maybeSingle()
  if (currentError || !current) return NextResponse.json({ ok: false, error: currentError ? 'Contractor management is not available until its migration is applied.' : 'Contractor not found.' }, { status: currentError ? 503 : 404 })
  if (patch.status === 'active') {
    const [{ count: serviceCount }, { count: areaCount }] = await Promise.all([
      admin.from('contractor_services').select('id', { count: 'exact', head: true }).eq('contractor_id', id).eq('is_active', true),
      admin.from('contractor_service_areas').select('id', { count: 'exact', head: true }).eq('contractor_id', id).eq('is_active', true),
    ])
    if (!serviceCount || !areaCount) return NextResponse.json({ ok: false, error: 'Configure at least one active service and ZIP code before activating.' }, { status: 400 })
  }
  const { error } = await admin.from('contractors').update(patch).eq('id', id)
  if (error) {
    console.error('contractor update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not update contractor.' }, { status: 500 })
  }
  await admin.from('contractor_activity').insert({
    contractor_id: id,
    activity_type: 'contractor_updated',
    description: 'Contractor profile or assignment settings updated by the site operator.',
    old_value: current,
    new_value: patch,
  })
  return NextResponse.json({ ok: true })
}
