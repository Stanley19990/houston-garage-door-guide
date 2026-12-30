import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ContractorDashboard } from '@/components/contractor-dashboard'
import { getContractorIdentity } from '@/lib/contractor-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const metadata: Metadata = { title: 'Contractor Dashboard', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function ContractorPage() {
  const identity = await getContractorIdentity()
  if (!identity) redirect('/contractor/login')
  const admin = supabaseAdmin()
  const { data: assignments, error } = await admin.from('lead_assignments')
    .select('id, lead_id, assignment_sequence, status, assigned_at, expires_at, agreed_price_cents, agreed_currency, billing_trigger, contractor_notes')
    .eq('contractor_id', identity.contractorId).order('assigned_at', { ascending: false }).limit(250)
  if (error) throw new Error('Could not load the company assignment dashboard.')
  const activeAssignments = (assignments ?? []).filter((item) => ['pending_notification', 'notified', 'acknowledged', 'accepted'].includes(item.status))
  const leadIds = [...new Set(activeAssignments.map((item) => item.lead_id))]
  const leadsResult = leadIds.length ? await admin.from('leads')
    .select('id, created_at, name, phone, email, zip, city, service_address, job_type, urgency, message, issue_answers, additional_instructions, preferred_date, preferred_window, appointment_status, image_paths, status')
    .in('id', leadIds) : { data: [], error: null }
  if (leadsResult.error) throw new Error('Could not load the lead details assigned to this company.')
  const leads = new Map((leadsResult.data ?? []).map((lead) => [lead.id, lead]))
  const cards = await Promise.all(activeAssignments.map(async (assignment) => {
    const lead = leads.get(assignment.lead_id)
    if (!lead) return { ...assignment, lead: null, photo_urls: [] }
    const paths = Array.isArray(lead.image_paths) ? lead.image_paths.filter((path): path is string => typeof path === 'string') : []
    const signed = paths.length ? await admin.storage.from('lead-photos').createSignedUrls(paths, 900) : { data: [] }
    return { ...assignment, lead, photo_urls: (signed.data ?? []).flatMap((item) => item.signedUrl ? [item.signedUrl] : []) }
  }))
  const [{ data: invoices, error: invoiceError }, { data: ledger, error: ledgerError }, { data: balanceCents, error: balanceError }] = await Promise.all([
    admin.from('contractor_invoices').select('id, invoice_number, period_start, period_end, subtotal_cents, credits_cents, total_cents, currency, status, due_at, paid_at, created_at').eq('contractor_id', identity.contractorId).order('created_at', { ascending: false }).limit(100),
    admin.from('contractor_ledger').select('id, transaction_type, amount_cents, currency, description, created_at, invoice_id').eq('contractor_id', identity.contractorId).order('created_at', { ascending: false }).limit(100),
    admin.rpc('contractor_ledger_balance', { p_contractor_id: identity.contractorId, p_auth_user_id: identity.userId }),
  ])
  if (invoiceError || ledgerError || balanceError) throw new Error('Could not load the company billing summary.')
  const summary = {
    pending: (assignments ?? []).filter((item) => ['pending_notification', 'notified', 'acknowledged'].includes(item.status)).length,
    accepted: cards.filter((item) => item.status === 'accepted' && item.lead?.status !== 'completed').length,
    scheduled: cards.filter((item) => item.lead?.status === 'scheduled').length,
    completed: cards.filter((item) => item.lead?.status === 'completed').length,
    declined: (assignments ?? []).filter((item) => item.status === 'rejected').length,
  }
  return <ContractorDashboard companyName={identity.companyName} role={identity.role} assignments={cards} invoices={invoices ?? []} ledger={ledger ?? []} summary={summary} balanceCents={Number(balanceCents ?? 0)} />
}
