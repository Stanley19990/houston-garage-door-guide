import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { InvoiceDocument } from '@/components/invoice-document'
import { getContractorIdentity } from '@/lib/contractor-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const metadata: Metadata = { title: 'Company Invoice', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function ContractorInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const identity = await getContractorIdentity()
  if (!identity) redirect('/contractor/login')
  const { id } = await params
  const admin = supabaseAdmin()
  const { data: invoice, error } = await admin.from('contractor_invoices').select('*').eq('id', id).eq('contractor_id', identity.contractorId).maybeSingle()
  if (error || !invoice) notFound()
  const [{ data: items }, { data: payments }] = await Promise.all([
    admin.from('contractor_invoice_items').select('id, description, quantity, unit_amount_cents, total_amount_cents').eq('invoice_id', id).eq('contractor_id', identity.contractorId).order('created_at'),
    admin.from('contractor_ledger').select('id, amount_cents, payment_method, payment_reference, created_at').eq('invoice_id', id).eq('contractor_id', identity.contractorId).eq('transaction_type', 'payment').order('created_at'),
  ])
  return <InvoiceDocument invoice={invoice} companyName={identity.companyName} items={items ?? []} payments={payments ?? []} />
}
