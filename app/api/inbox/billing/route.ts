import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/
function error(message: string, status = 400) { return NextResponse.json({ ok: false, error: message }, { status }) }

export async function GET() {
  if (!(await isInboxAuthed())) return error('Sign in required.', 401)
  const admin = supabaseAdmin()
  const [{ data: contractors, error: contractorsError }, { data: invoices, error: invoicesError }, { data: ledger, error: ledgerError }, { data: balances, error: balancesError }, { data: disputes, error: disputesError }] = await Promise.all([
    admin.from('contractors').select('id, company_name, status, billing_period, payment_terms_days').order('company_name').limit(500),
    admin.from('contractor_invoices').select('id, contractor_id, invoice_number, period_start, period_end, subtotal_cents, credits_cents, total_cents, currency, status, issued_at, due_at, paid_at, created_at').order('created_at', { ascending: false }).limit(500),
    admin.from('contractor_ledger').select('id, contractor_id, invoice_id, transaction_type, amount_cents, currency, description, payment_method, payment_reference, created_at').order('created_at', { ascending: false }).limit(1000),
    admin.rpc('admin_contractor_balances'),
    admin.from('lead_disputes').select('id, contractor_id, lead_id, reason, description, status, resolution_notes, credit_amount_cents, created_at, contractors(company_name), leads(job_type, zip)').order('created_at', { ascending: false }).limit(250),
  ])
  if (contractorsError || invoicesError || ledgerError || balancesError || disputesError) return error('Billing is unavailable until the multi-contractor migration is applied.', 503)
  return NextResponse.json({ ok: true, contractors: contractors ?? [], invoices: invoices ?? [], ledger: ledger ?? [], balances: balances ?? [], disputes: disputes ?? [] })
}

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return error('Sign in required.', 401)
  const body = await request.json().catch(() => null)
  const admin = supabaseAdmin()
  let result: { data: unknown; error: { message: string } | null }
  if (body?.action === 'generate_invoice') {
    const contractorId = typeof body.contractor_id === 'string' ? body.contractor_id : ''
    const start = typeof body.period_start === 'string' ? body.period_start : ''
    const end = typeof body.period_end === 'string' ? body.period_end : ''
    if (!UUID.test(contractorId) || !DATE.test(start) || !DATE.test(end) || end < start) return error('Choose a contractor and a valid invoice period.')
    result = await admin.rpc('generate_contractor_invoice', { p_contractor_id: contractorId, p_period_start: start, p_period_end: end, p_created_by: null })
  } else if (body?.action === 'issue_invoice') {
    const invoiceId = typeof body.invoice_id === 'string' ? body.invoice_id : ''
    if (!UUID.test(invoiceId)) return error('Choose a valid invoice.')
    result = await admin.rpc('issue_contractor_invoice', { p_invoice_id: invoiceId, p_issued_by: null })
  } else if (body?.action === 'record_payment') {
    const invoiceId = typeof body.invoice_id === 'string' ? body.invoice_id : ''
    const amountCents = Number(body.amount_cents)
    const method = typeof body.payment_method === 'string' ? body.payment_method.trim().slice(0, 80) : ''
    const reference = typeof body.payment_reference === 'string' ? body.payment_reference.trim().slice(0, 200) : ''
    const key = typeof body.idempotency_key === 'string' ? body.idempotency_key : ''
    if (!UUID.test(invoiceId) || !UUID.test(key) || !Number.isInteger(amountCents) || amountCents <= 0 || method.length < 2) return error('Enter a valid invoice, payment amount, method, and reference key.')
    result = await admin.rpc('record_contractor_payment', { p_invoice_id: invoiceId, p_amount_cents: amountCents, p_payment_method: method, p_payment_reference: reference, p_idempotency_key: key, p_created_by: null })
  } else if (body?.action === 'record_credit') {
    const contractorId = typeof body.contractor_id === 'string' ? body.contractor_id : ''
    const invoiceId = typeof body.invoice_id === 'string' && body.invoice_id ? body.invoice_id : null
    const amountCents = Number(body.amount_cents)
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : ''
    const key = typeof body.idempotency_key === 'string' ? body.idempotency_key : randomUUID()
    if (!UUID.test(contractorId) || (invoiceId && !UUID.test(invoiceId)) || !Number.isInteger(amountCents) || amountCents <= 0 || description.length < 3 || !UUID.test(key)) return error('Enter a valid contractor, credit amount, and reason.')
    result = await admin.rpc('record_contractor_credit', { p_contractor_id: contractorId, p_amount_cents: amountCents, p_description: description, p_invoice_id: invoiceId, p_idempotency_key: key, p_created_by: null })
  } else if (body?.action === 'resolve_dispute') {
    const disputeId = typeof body.dispute_id === 'string' ? body.dispute_id : ''
    const resolution = body.resolution === 'approved' || body.resolution === 'rejected' ? body.resolution : ''
    const notes = typeof body.resolution_notes === 'string' ? body.resolution_notes.trim().slice(0, 3000) : ''
    const creditCents = body.credit_cents === null || body.credit_cents === undefined ? null : Number(body.credit_cents)
    if (!UUID.test(disputeId) || !resolution || notes.length < 3 || (resolution === 'approved' && (!Number.isInteger(creditCents) || (creditCents ?? 0) <= 0))) return error('Choose a resolution and include review notes. Approved disputes require a credit amount.')
    result = await admin.rpc('resolve_lead_dispute', { p_dispute_id: disputeId, p_resolution: resolution, p_resolution_notes: notes, p_credit_cents: creditCents, p_reviewed_by: null })
  } else return error('Choose a supported billing action.')
  if (result.error) {
    console.error('admin billing action failed:', result.error.message)
    const message = result.error.message.includes('no_uninvoiced_ledger_entries') ? 'There are no unbilled ledger entries for that contractor and period.'
      : result.error.message.includes('payment_exceeds_balance') ? 'Payment exceeds the invoice balance.'
        : result.error.message.includes('credit_exceeds_open_balance') ? 'Credit exceeds the remaining invoice balance.'
          : result.error.message.includes('credit_exceeds_lead_charge') ? 'Dispute credit exceeds the original charge minus credits already issued.'
          : 'Could not save that billing action. Review the invoice and try again.'
    return error(message, 409)
  }
  return NextResponse.json({ ok: true, id: result.data ?? null })
}
