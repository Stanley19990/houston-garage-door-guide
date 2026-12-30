import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const SERVICES: Record<string, string> = {
  garage_door_repair: 'Garage Door Repair',
  garage_door_installation: 'Garage Door Installation',
  garage_door_replacement: 'Garage Door Replacement',
  opener_repair: 'Garage Door Opener Repair',
  opener_installation: 'Garage Door Opener Installation',
  opener_motor_replacement: 'Garage Door Opener Motor Replacement',
  spring_repair: 'Broken Spring Repair',
  cable_repair: 'Cable Repair',
  track_roller_repair: 'Track and Roller Repair',
  maintenance: 'Garage Door Maintenance',
  commercial_service: 'Commercial Garage Door Service',
  other: 'Other',
}

function error(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

export async function GET() {
  if (!(await isInboxAuthed())) return error('Sign in required.', 401)
  const { data, error: queryError } = await supabaseAdmin()
    .from('contractors')
    .select('id, company_name, legal_business_name, contact_person, email, phone, alternate_phone, website, business_address, city, state, postal_code, status, assignment_status, assignment_priority, lead_capacity, billing_period, payment_terms_days, internal_notes, notify_email, notify_sms, created_at, updated_at, contractor_services(id, service_code, service_name, is_active), contractor_service_areas(id, zip_code, is_active, priority)')
    .order('assignment_priority', { ascending: true })
    .order('company_name', { ascending: true })

  if (queryError) {
    console.error('contractor list failed:', queryError.message)
    return error('Contractor management is not available until the multi-contractor migration is applied.', 503)
  }
  const { data: assignments, error: assignmentError } = await supabaseAdmin()
    .from('lead_assignments').select('contractor_id, status, leads(status)').limit(10000)
  if (assignmentError) return error('Contractor performance data is not available.', 503)
  const performance = new Map<string, { total: number; pending: number; accepted: number; rejected: number; expired: number; completed: number }>()
  for (const assignment of assignments ?? []) {
    const stats = performance.get(assignment.contractor_id) ?? { total: 0, pending: 0, accepted: 0, rejected: 0, expired: 0, completed: 0 }
    stats.total += 1
    if (['pending_notification', 'notified', 'acknowledged'].includes(assignment.status)) stats.pending += 1
    if (assignment.status === 'accepted') stats.accepted += 1
    if (assignment.status === 'rejected') stats.rejected += 1
    if (assignment.status === 'expired') stats.expired += 1
    const lead = Array.isArray(assignment.leads) ? assignment.leads[0] : assignment.leads
    if (assignment.status === 'accepted' && lead?.status === 'completed') stats.completed += 1
    performance.set(assignment.contractor_id, stats)
  }
  const contractors = (data ?? []).map((contractor) => {
    const stats = performance.get(contractor.id) ?? { total: 0, pending: 0, accepted: 0, rejected: 0, expired: 0, completed: 0 }
    const resolved = stats.accepted + stats.rejected + stats.expired
    return { ...contractor, performance: { ...stats, acceptance_rate_percent: resolved ? Math.round(stats.accepted * 100 / resolved) : null } }
  })
  return NextResponse.json({ ok: true, contractors })
}

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return error('Sign in required.', 401)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return error('Invalid request.')
  const input = body as Record<string, unknown>

  const text = (key: string, max: number) => typeof input[key] === 'string' ? (input[key] as string).trim().slice(0, max) : ''
  const companyName = text('company_name', 180)
  const contactPerson = text('contact_person', 160)
  const email = text('email', 200).toLowerCase()
  const phone = text('phone', 30)
  const city = text('city', 100)
  const services = Array.isArray(input.service_codes) ? [...new Set(input.service_codes.filter((x): x is string => typeof x === 'string'))] : []
  const zipCodes = Array.isArray(input.zip_codes) ? [...new Set(input.zip_codes.filter((x): x is string => typeof x === 'string').map((x) => x.trim()))] : []

  if (companyName.length < 2 || contactPerson.length < 2 || !city) return error('Company, contact person, and city are required.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, '').length < 10) return error('Enter a valid business email and phone number.')
  if (services.some((service) => !Object.hasOwn(SERVICES, service))) return error('One or more services are invalid.')
  if (zipCodes.some((zip) => !/^\d{5}$/.test(zip))) return error('Enter valid five-digit ZIP codes.')

  const status = input.status === 'active' ? 'active' : 'inactive'
  const assignmentStatus = input.assignment_status === 'enabled' ? 'enabled' : 'paused'
  if (status === 'active' && (!services.length || !zipCodes.length)) return error('Add at least one service and ZIP code before activating a contractor.')

  const priority = Number(input.assignment_priority ?? 100)
  const capacity = Number(input.lead_capacity ?? 10)
  const paymentTerms = Number(input.payment_terms_days ?? 7)
  const billingPeriod = input.billing_period === 'monthly' ? 'monthly' : 'weekly'
  if (!Number.isInteger(priority) || priority < 0 || !Number.isInteger(capacity) || capacity < 1 || capacity > 1000 || !Number.isInteger(paymentTerms) || paymentTerms < 1 || paymentTerms > 90) return error('Priority, lead capacity, or payment terms are invalid.')

  const admin = supabaseAdmin()
  const { data: contractor, error: insertError } = await admin.from('contractors').insert({
    company_name: companyName,
    legal_business_name: text('legal_business_name', 180) || null,
    contact_person: contactPerson,
    email,
    phone,
    alternate_phone: text('alternate_phone', 30) || null,
    website: text('website', 300) || null,
    business_address: text('business_address', 300) || null,
    city,
    state: (text('state', 2) || 'TX').toUpperCase(),
    postal_code: text('postal_code', 5) || null,
    status,
    assignment_status: assignmentStatus,
    assignment_priority: priority,
    lead_capacity: capacity,
    billing_period: billingPeriod,
    payment_terms_days: paymentTerms,
    internal_notes: text('internal_notes', 5000) || null,
    notify_email: input.notify_email !== false,
    notify_sms: input.notify_sms === true,
  }).select('id').single()

  if (insertError || !contractor) {
    console.error('contractor create failed:', insertError?.message)
    return error('Could not create contractor. Check that the migration is applied and the details are valid.', 500)
  }

  const serviceRows = services.map((service_code) => ({ contractor_id: contractor.id, service_code, service_name: SERVICES[service_code], is_active: true }))
  const areaRows = zipCodes.map((zip_code, priorityIndex) => ({ contractor_id: contractor.id, zip_code, priority: priorityIndex, is_active: true }))
  const serviceResult = serviceRows.length ? await admin.from('contractor_services').insert(serviceRows) : { error: null }
  const areaResult = areaRows.length ? await admin.from('contractor_service_areas').insert(areaRows) : { error: null }
  if (serviceResult.error || areaResult.error) {
    await admin.from('contractor_services').delete().eq('contractor_id', contractor.id)
    await admin.from('contractor_service_areas').delete().eq('contractor_id', contractor.id)
    await admin.from('contractors').delete().eq('id', contractor.id)
    console.error('contractor service-area setup failed:', serviceResult.error?.message ?? areaResult.error?.message)
    return error('Could not save the contractor services and coverage. No contractor was created.', 500)
  }

  await admin.from('contractor_activity').insert({
    contractor_id: contractor.id,
    activity_type: 'contractor_created',
    description: 'Contractor profile created by the site operator.',
    new_value: { company_name: companyName, status, assignment_status: assignmentStatus, service_codes: services, zip_codes: zipCodes },
  })

  return NextResponse.json({ ok: true, id: contractor.id }, { status: 201 })
}
