import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { InvoiceDocument } from '@/components/invoice-document'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const metadata: Metadata = { title: 'Contractor Invoice', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) redirect('/lead-inbox/login')
  const { id } = await params
  const admin = supabaseAdmin()
  const { data: invoice, error } = await admin.from('contractor_invoices').select('*').eq('id', id).maybeSingle()
  if (error || !invoice) notFound()
  const [{ data: contractor }, { data: items }, { data: payments }] = await Promise.all([
    admin.from('contractors').select('company_name').eq('id', invoice.contractor_id).single(),
    admin.from('contractor_invoice_items').select('id, description, quantity, unit_amount_cents, total_amount_cents').eq('invoice_id', id).order('created_at'),
    admin.from('contractor_ledger').select('id, amount_cents, payment_method, payment_reference, created_at').eq('invoice_id', id).eq('transaction_type', 'payment').order('created_at'),
  ])
  if (!contractor) notFound()
  return <InvoiceDocument invoice={invoice} companyName={contractor.company_name} items={items ?? []} payments={payments ?? []} />
}
