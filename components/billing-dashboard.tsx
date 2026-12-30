'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'

type Contractor = { id: string; company_name: string; status: string; billing_period: string; payment_terms_days: number }
type Invoice = { id: string; contractor_id: string; invoice_number: string; period_start: string; period_end: string; subtotal_cents: number; credits_cents: number; total_cents: number; currency: string; status: string; issued_at: string | null; due_at: string | null; paid_at: string | null; created_at: string }
type Entry = { id: string; contractor_id: string; invoice_id: string | null; transaction_type: string; amount_cents: number; currency: string; description: string; payment_method: string | null; payment_reference: string | null; created_at: string }
type Balance = { contractor_id: string; balance_cents: number }
type Dispute = { id: string; contractor_id: string; lead_id: string; reason: string; description: string; status: string; resolution_notes: string | null; credit_amount_cents: number | null; created_at: string; contractors: { company_name: string } | { company_name: string }[] | null; leads: { job_type: string; zip: string } | { job_type: string; zip: string }[] | null }
function money(cents: number, currency = 'USD') { return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: currency.trim() }) }
function cents(input: string) { const match = input.trim().match(/^(\d{1,8})(?:\.(\d{1,2}))?$/); return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : null }

export function BillingDashboard() {
  const [contractors, setContractors] = useState<Contractor[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [ledger, setLedger] = useState<Entry[]>([])
  const [balances, setBalances] = useState<Balance[]>([])
  const [disputes, setDisputes] = useState<Dispute[]>([])
  const [companyId, setCompanyId] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('')
  const [reference, setReference] = useState('')
  const [creditDescription, setCreditDescription] = useState('')
  const [creditInvoiceId, setCreditInvoiceId] = useState('')
  const [creditAmount, setCreditAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const paymentKey = useRef<string | null>(null)

  async function refresh() {
    try {
      const response = await fetch('/api/inbox/billing')
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load billing.')
      setContractors(data.contractors); setInvoices(data.invoices); setLedger(data.ledger); setBalances(data.balances); setDisputes(data.disputes)
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Could not load billing.') }
  }
  useEffect(() => { void refresh() }, [])
  const selectedInvoices = useMemo(() => invoices.filter((invoice) => !companyId || invoice.contractor_id === companyId), [companyId, invoices])
  const selectedLedger = useMemo(() => ledger.filter((item) => !companyId || item.contractor_id === companyId), [companyId, ledger])
  const selectedBalance = balances.filter((item) => !companyId || item.contractor_id === companyId).reduce((sum, item) => sum + Number(item.balance_cents), 0)

  async function action(payload: Record<string, unknown>, keepPaymentKey = false) {
    setBusy(true); setNotice(''); setError('')
    try {
      const response = await fetch('/api/inbox/billing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Billing action failed.')
      if (keepPaymentKey) paymentKey.current = null
      setNotice('Billing record saved. No external payment or invoice email was sent.')
      await refresh()
      return true
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Billing action failed.'); return false }
    finally { setBusy(false) }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyId) return setError('Select a contractor first.')
    await action({ action: 'generate_invoice', contractor_id: companyId, period_start: start, period_end: end })
  }
  async function payment(event: FormEvent<HTMLFormElement>, invoice: Invoice) {
    event.preventDefault()
    const amountCents = cents(amount)
    if (amountCents === null || amountCents <= 0) return setError('Enter a payment amount with up to two decimal places.')
    paymentKey.current ||= crypto.randomUUID()
    const saved = await action({ action: 'record_payment', invoice_id: invoice.id, amount_cents: amountCents, payment_method: method, payment_reference: reference, idempotency_key: paymentKey.current }, true)
    if (saved) { setAmount(''); setMethod(''); setReference('') }
  }
  async function credit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amountCents = cents(creditAmount)
    if (!companyId || amountCents === null || amountCents <= 0) return setError('Choose a contractor and enter a valid credit amount.')
    const saved = await action({ action: 'record_credit', contractor_id: companyId, invoice_id: creditInvoiceId || null, amount_cents: amountCents, description: creditDescription, idempotency_key: crypto.randomUUID() })
    if (saved) { setCreditAmount(''); setCreditDescription(''); setCreditInvoiceId('') }
  }
  async function resolveDispute(dispute: Dispute, resolution: 'approved' | 'rejected', notes: string, amountText: string) {
    const creditCents = resolution === 'approved' ? cents(amountText) : null
    if (resolution === 'approved' && (creditCents === null || creditCents <= 0)) { setError('Enter a valid credit for this dispute.'); return }
    await action({ action: 'resolve_dispute', dispute_id: dispute.id, resolution, resolution_notes: notes, credit_cents: creditCents })
  }

  return <section className="glass mt-6 rounded-2xl p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Billing operations</h2><p className="mt-1 text-xs leading-5 text-white/50">Draft invoices from real ledger entries, issue them, record offline payments, and add auditable credits. No payment processor is connected.</p></div><button type="button" disabled={busy} onClick={() => void refresh()} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Refresh</button></div>
    <label className="mt-4 block max-w-xl text-xs text-white/50">Contractor company<select className="mt-1 w-full" value={companyId} onChange={(event) => setCompanyId(event.target.value)}><option value="">All companies</option>{contractors.map((company) => <option key={company.id} value={company.id}>{company.company_name} · {company.status}</option>)}</select></label>
    <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-white/45">Ledger balance</p><p className="mt-1 text-lg font-semibold text-amber-200">{money(selectedBalance)}</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-white/45">Invoices in view</p><p className="mt-1 text-lg font-semibold">{selectedInvoices.length}</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-xs text-white/45">Uninvoiced records in view</p><p className="mt-1 text-lg font-semibold">{selectedLedger.filter((entry) => !entry.invoice_id && ['lead_charge', 'credit', 'adjustment'].includes(entry.transaction_type)).length}</p></div></div>
    <form onSubmit={generate} className="mt-4 grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><label className="text-xs text-white/45">Period start<input required type="date" className="mt-1 w-full" value={start} onChange={(event) => setStart(event.target.value)} /></label><label className="text-xs text-white/45">Period end<input required type="date" className="mt-1 w-full" value={end} onChange={(event) => setEnd(event.target.value)} /></label><p className="self-end pb-2 text-xs text-white/40">Creates a draft from uninvoiced charges, credits, and adjustments.</p><button disabled={busy || !companyId} className="rounded-xl bg-[#ff9a21] px-4 py-3 text-sm font-semibold text-black disabled:opacity-40">Draft invoice</button></form>
    <form onSubmit={credit} className="mt-3 grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-[1fr_1fr_1.4fr_auto]"><label className="text-xs text-white/45">Credit amount (USD)<input required inputMode="decimal" className="mt-1 w-full" value={creditAmount} onChange={(event) => setCreditAmount(event.target.value)} placeholder="25.00" /></label><label className="text-xs text-white/45">Apply to invoice (optional)<select className="mt-1 w-full" value={creditInvoiceId} onChange={(event) => setCreditInvoiceId(event.target.value)}><option value="">Company ledger credit</option>{selectedInvoices.filter((invoice) => !['paid', 'void'].includes(invoice.status)).map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.invoice_number}</option>)}</select></label><label className="text-xs text-white/45">Credit reason<input required minLength={3} maxLength={500} className="mt-1 w-full" value={creditDescription} onChange={(event) => setCreditDescription(event.target.value)} /></label><button disabled={busy || !companyId} className="rounded-xl border border-white/20 px-4 py-3 text-sm disabled:opacity-40">Record credit</button></form>
    {error && <p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}{notice && <p role="status" className="mt-3 text-sm text-amber-100">{notice}</p>}
    <div className="mt-5 space-y-3">{selectedInvoices.length === 0 ? <p className="text-sm text-white/45">No invoices have been generated.</p> : selectedInvoices.map((invoice) => { const paid = selectedLedger.filter((item) => item.invoice_id === invoice.id && item.transaction_type === 'payment').reduce((sum, item) => sum - item.amount_cents, 0); const remaining = Math.max(0, invoice.total_cents - paid); return <article key={invoice.id} className="rounded-xl border border-white/10 p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium">{invoice.invoice_number} <span className="text-xs text-white/45">· {invoice.status}</span></h3><a href={'/lead-inbox/invoices/' + invoice.id} className="mt-1 inline-block text-xs text-amber-200">View / print invoice</a><p className="mt-1 text-xs text-white/45">{contractors.find((item) => item.id === invoice.contractor_id)?.company_name} · {invoice.period_start} to {invoice.period_end} · due {invoice.due_at?.slice(0, 10) || 'not issued'}</p><p className="mt-1 text-xs text-white/50">Subtotal {money(invoice.subtotal_cents, invoice.currency)} · credits {money(invoice.credits_cents, invoice.currency)} · balance {money(remaining, invoice.currency)}</p></div><div className="flex gap-2">{invoice.status === 'draft' && <button type="button" disabled={busy} onClick={() => void action({ action: 'issue_invoice', invoice_id: invoice.id })} className="rounded-lg border border-amber-300/25 px-3 py-2 text-xs text-amber-100">Issue invoice</button>}</div></div>{['issued', 'partially_paid', 'overdue'].includes(invoice.status) && remaining > 0 && <form onSubmit={(event) => void payment(event, invoice)} className="mt-3 grid gap-2 border-t border-white/[.07] pt-3 sm:grid-cols-[.7fr_1fr_1fr_auto]"><label className="text-xs text-white/45">Amount<input required inputMode="decimal" className="mt-1 w-full" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></label><label className="text-xs text-white/45">Method<input required maxLength={80} className="mt-1 w-full" value={method} onChange={(event) => setMethod(event.target.value)} placeholder="Check, bank transfer..." /></label><label className="text-xs text-white/45">Reference (optional)<input maxLength={200} className="mt-1 w-full" value={reference} onChange={(event) => setReference(event.target.value)} /></label><button disabled={busy} className="self-end rounded-lg border border-white/20 px-3 py-2 text-xs disabled:opacity-40">Record offline payment</button></form>}</article> })}</div>
    <details className="mt-4"><summary className="cursor-pointer text-sm text-white/60">Recent ledger ({selectedLedger.length})</summary><div className="mt-2 max-h-72 space-y-2 overflow-auto">{selectedLedger.slice(0, 100).map((entry) => <p key={entry.id} className="flex justify-between gap-3 border-b border-white/[.06] pb-2 text-xs"><span>{contractors.find((item) => item.id === entry.contractor_id)?.company_name} · {entry.description} · {entry.transaction_type.replaceAll('_', ' ')}</span><span>{money(entry.amount_cents, entry.currency)}</span></p>)}</div></details>
    <section className="mt-5 border-t border-white/10 pt-4"><h3 className="font-semibold">Lead disputes</h3>{disputes.filter((dispute) => !companyId || dispute.contractor_id === companyId).length === 0 ? <p className="mt-2 text-sm text-white/45">No disputes have been filed.</p> : <div className="mt-3 space-y-2">{disputes.filter((dispute) => !companyId || dispute.contractor_id === companyId).map((dispute) => <DisputeCard key={dispute.id} dispute={dispute} companyName={contractors.find((item) => item.id === dispute.contractor_id)?.company_name || 'Contractor'} busy={busy} onResolve={resolveDispute} />)}</div>}</section>
  </section>
}

function DisputeCard({ dispute, companyName, busy, onResolve }: { dispute: Dispute; companyName: string; busy: boolean; onResolve: (dispute: Dispute, resolution: 'approved' | 'rejected', notes: string, amount: string) => Promise<void> }) {
  const [notes, setNotes] = useState('')
  const [amount, setAmount] = useState('')
  const lead = Array.isArray(dispute.leads) ? dispute.leads[0] : dispute.leads
  return <article className="rounded-xl border border-white/10 p-3"><div className="flex flex-wrap justify-between gap-2"><div><p className="text-sm font-medium">{companyName} · {lead?.job_type || 'Service request'} · ZIP {lead?.zip || '—'}</p><p className="mt-1 text-xs text-white/45">{dispute.reason.replaceAll('_', ' ')} · {dispute.status} · {new Date(dispute.created_at).toLocaleDateString()}</p><p className="mt-2 text-sm text-white/70">{dispute.description}</p>{dispute.resolution_notes && <p className="mt-2 text-xs text-white/50">Review: {dispute.resolution_notes}</p>}</div></div>{['open', 'under_review'].includes(dispute.status) && <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_.5fr_auto_auto]"><label className="text-xs text-white/45">Resolution notes<input minLength={3} className="mt-1 w-full" value={notes} onChange={(event) => setNotes(event.target.value)} /></label><label className="text-xs text-white/45">Credit amount (approve)<input inputMode="decimal" className="mt-1 w-full" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></label><button type="button" disabled={busy || notes.trim().length < 3 || !amount} onClick={() => void onResolve(dispute, 'approved', notes, amount)} className="self-end rounded-lg border border-emerald-300/25 px-3 py-2 text-xs text-emerald-100 disabled:opacity-40">Approve + credit</button><button type="button" disabled={busy || notes.trim().length < 3} onClick={() => void onResolve(dispute, 'rejected', notes, '')} className="self-end rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40">Reject dispute</button></div>}</article>
}
