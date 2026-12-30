import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const SERVICES = ['garage_door_repair', 'garage_door_installation', 'garage_door_replacement', 'opener_repair', 'opener_installation', 'opener_motor_replacement', 'spring_repair', 'cable_repair', 'track_roller_repair', 'maintenance', 'commercial_service', 'other']

export async function GET() {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { data, error } = await supabaseAdmin().from('contractor_pricing')
    .select('id, contractor_id, service_code, price_cents, currency, billing_trigger, is_active, effective_from, effective_until, contractors(company_name)')
    .order('effective_from', { ascending: false }).limit(1000)
  if (error) return NextResponse.json({ ok: false, error: 'Pricing records are not available until the multi-contractor migration is applied.' }, { status: 503 })
  return NextResponse.json({ ok: true, pricing: data ?? [] })
}

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const contractorId = typeof body?.contractor_id === 'string' ? body.contractor_id : ''
  const serviceCode = typeof body?.service_code === 'string' ? body.service_code : ''
  const priceText = typeof body?.price === 'string' ? body.price.trim() : ''
  const trigger = body?.billing_trigger === 'qualified_lead_delivered' ? 'qualified_lead_delivered' : 'accepted_qualified_lead'
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contractorId) || !SERVICES.includes(serviceCode)) {
    return NextResponse.json({ ok: false, error: 'Choose a valid contractor and service.' }, { status: 400 })
  }
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(priceText)) return NextResponse.json({ ok: false, error: 'Enter a non-negative price with up to two decimal places.' }, { status: 400 })
  const [whole, decimal = ''] = priceText.split('.')
  const priceCents = Number(whole) * 100 + Number(decimal.padEnd(2, '0'))
  if (!Number.isSafeInteger(priceCents)) return NextResponse.json({ ok: false, error: 'Price is out of range.' }, { status: 400 })
  const { data, error } = await supabaseAdmin().rpc('set_contractor_price', {
    p_contractor_id: contractorId,
    p_service_code: serviceCode,
    p_price_cents: priceCents,
    p_billing_trigger: trigger,
  })
  if (error) {
    console.error('contractor price update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not save pricing. Confirm the contractor is configured for this service.' }, { status: 400 })
  }
  return NextResponse.json({ ok: true, id: data }, { status: 201 })
}
