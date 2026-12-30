'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut, LockKeyhole, Phone } from 'lucide-react'
import { ContractorDisputeForm } from '@/components/contractor-dispute-form'

type Assignment = {
  id: string; lead_id: string; assignment_sequence: number; status: string; assigned_at: string; expires_at: string | null
  agreed_price_cents: number; agreed_currency: string; billing_trigger: string; contractor_notes: string | null
  lead: null | { id: string; created_at: string; name: string; phone: string; email: string | null; zip: string; city: string | null; service_address: string | null; job_type: string; urgency: string; message: string | null; issue_answers: Record<string, string> | null; additional_instructions: string | null; preferred_date: string | null; preferred_window: string | null; appointment_status: string; status: string }
  photo_urls: string[]
}
type Invoice = { id: string; invoice_number: string; period_start: string; period_end: string; total_cents: number; currency: string; status: string; due_at: string | null }
type LedgerEntry = { id: string; transaction_type: string; amount_cents: number; currency: string; description: string; created_at: string }

function money(cents: number, currency: string) { return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: currency.trim() }) }

export function ContractorDashboard({ companyName, role, assignments, invoices, ledger, summary, balanceCents }: { companyName: string; role: string; assignments: Assignment[]; invoices: Invoice[]; ledger: LedgerEntry[]; summary: { pending: number; accepted: number; scheduled: number; completed: number; declined: number }; balanceCents: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({})

  async function respond(assignment: Assignment, response: 'accepted' | 'rejected') {
    const reason = response === 'rejected' ? window.prompt('Why is the company declining this request?')?.trim() ?? '' : ''
    if (response === 'rejected' && reason.length < 3) return
    setBusy(assignment.id); setNotice('')
    try {
      const result = await fetch(`/api/contractor/assignments/${assignment.id}/response`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ response, reason }) })
      const body = await result.json()
      if (!result.ok) throw new Error(body.error || 'Could not record response.')
      setNotice(response === 'accepted' ? 'Lead accepted. Contact the homeowner directly to confirm scheduling.' : 'Decline recorded. This assignment is no longer active for your company.')
      router.refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not record response.') }
    finally { setBusy('') }
  }

  async function update(assignment: Assignment, status: string) {
    setBusy(assignment.id); setNotice('')
    try {
      const result = await fetch(`/api/contractor/assignments/${assignment.id}/update`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status, notes: noteDraft[assignment.id] ?? assignment.contractor_notes ?? '' }) })
      const body = await result.json()
      if (!result.ok) throw new Error(body.error || 'Could not update job.')
      setNotice('Job update saved.'); router.refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not update job.') }
    finally { setBusy('') }
  }

  async function signOut() {
    await fetch('/api/contractor/logout', { method: 'POST' }).catch(() => null)
    router.replace('/contractor/login'); router.refresh()
  }

  return <main className="min-h-screen bg-[#0a0c10] text-[#f6f5f2]"><div className="mx-auto max-w-6xl px-5 py-8 md:py-12"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="kicker">Company portal · {role}</p><h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{companyName}</h1><p className="mt-2 text-sm text-white/50">Company-wide assigned leads and billing records.</p></div><div className="flex gap-2"><ChangePassword /><button type="button" onClick={() => void signOut()} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white/70"><LogOut size={15} /> Sign out</button></div></div>
    <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6"><Metric label="Awaiting response" value={summary.pending} /><Metric label="Accepted" value={summary.accepted} /><Metric label="Scheduled" value={summary.scheduled} /><Metric label="Completed" value={summary.completed} /><Metric label="Declined" value={summary.declined} /><Metric label="Ledger balance" value={money(balanceCents, ledger[0]?.currency || 'USD')} /></div>
    <section className="mt-8"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Assigned leads</h2><p className="mt-1 text-xs text-white/45">Contact the homeowner directly after accepting. A requested appointment time is not confirmed until you arrange it with them.</p></div><p className="text-xs text-white/40">A pending request is visible here even when no email or SMS provider is connected.</p></div>
      {notice && <p role="status" className="mt-4 rounded-xl border border-amber-300/25 bg-amber-400/[.06] p-3 text-sm text-amber-100">{notice}</p>}
      {assignments.length === 0 ? <p className="mt-4 rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/45">No active leads are assigned to this company.</p> : <div className="mt-4 space-y-3">{assignments.map((assignment) => <article key={assignment.id} className="glass rounded-2xl p-4 sm:p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs uppercase tracking-wider text-amber-200">Request {assignment.lead_id.slice(0, 8).toUpperCase()} · offer {assignment.assignment_sequence}</p><h3 className="mt-1 text-lg font-semibold">{assignment.lead?.job_type || 'Lead details unavailable'}</h3><p className="mt-1 text-xs text-white/50">Assignment {assignment.status.replaceAll('_', ' ')} · offered {new Date(assignment.assigned_at).toLocaleString()}</p></div><p className="text-sm text-white/70">Agreed lead rate {money(assignment.agreed_price_cents, assignment.agreed_currency)}<span className="block text-right text-[11px] text-white/40">{assignment.billing_trigger.replaceAll('_', ' ')}</span></p></div>
        {assignment.lead && <><div className="mt-4 grid gap-4 border-t border-white/10 pt-4 md:grid-cols-2"><div><h4 className="text-xs uppercase tracking-wider text-white/40">Homeowner request</h4><p className="mt-2 font-medium">{assignment.lead.name}</p><div className="mt-1 flex flex-wrap gap-x-4 gap-y-2 text-sm"><a className="inline-flex items-center gap-1.5 text-amber-200" href={`tel:${assignment.lead.phone}`}><Phone size={13} />{assignment.lead.phone}</a>{assignment.lead.email && <a className="text-amber-200" href={`mailto:${assignment.lead.email}`}>{assignment.lead.email}</a>}</div><p className="mt-2 text-sm text-white/60">{assignment.lead.service_address ? `${assignment.lead.service_address}, ` : ''}{assignment.lead.city || 'Houston'}, TX {assignment.lead.zip}</p><p className="mt-2 text-xs text-white/45">Preferred appointment: {assignment.lead.preferred_date || 'No date'} · {assignment.lead.preferred_window || 'No window'} · {assignment.lead.appointment_status} confirmation</p></div><div><h4 className="text-xs uppercase tracking-wider text-white/40">Problem details</h4><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">{assignment.lead.message || 'No additional description provided.'}</p>{assignment.lead.issue_answers && Object.keys(assignment.lead.issue_answers).length > 0 && <ul className="mt-2 space-y-1 text-xs text-white/55">{Object.entries(assignment.lead.issue_answers).map(([key, value]) => <li key={key}>{key}: {value}</li>)}</ul>}{assignment.lead.additional_instructions && <p className="mt-2 text-xs text-white/55">Instructions: {assignment.lead.additional_instructions}</p>}</div></div>
          {assignment.photo_urls.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{assignment.photo_urls.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Homeowner photo ${index + 1}`} className="h-20 w-20 rounded-lg border border-white/15 object-cover" /></a>)}</div>}
          {['pending_notification', 'notified', 'acknowledged'].includes(assignment.status) && <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy === assignment.id} onClick={() => void respond(assignment, 'accepted')} className="rounded-xl bg-[#ff9a21] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50">Accept lead</button><button type="button" disabled={busy === assignment.id} onClick={() => void respond(assignment, 'rejected')} className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white/75 disabled:opacity-50">Decline with reason</button></div>}
          {assignment.status === 'accepted' && <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"><label className="text-xs text-white/50">Company notes about this lead<textarea className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" rows={2} maxLength={3000} value={noteDraft[assignment.id] ?? assignment.contractor_notes ?? ''} onChange={(event) => setNoteDraft((current) => ({ ...current, [assignment.id]: event.target.value }))} placeholder="Private to your company and platform operations" /></label><label className="text-xs text-white/50">Update job status<select id={`status-${assignment.id}`} className="mt-1 block min-w-44"><option value="contacted">Contacted homeowner</option><option value="scheduled">Appointment scheduled</option><option value="in_progress">Work in progress</option><option value="serviced">Service performed</option><option value="completed">Completed</option></select><button type="button" disabled={busy === assignment.id} onClick={() => { const select = document.getElementById(`status-${assignment.id}`) as HTMLSelectElement | null; if (select) void update(assignment, select.value) }} className="mt-2 rounded-xl border border-amber-300/30 px-3 py-2 text-xs text-amber-100 disabled:opacity-50">Save update</button></label></div>}
          {assignment.status === 'accepted' && <ContractorDisputeForm assignmentId={assignment.id} />}
        </>}
      </article>)}</div>}
    </section>
    <section className="mt-9 grid gap-5 lg:grid-cols-2"><div className="glass rounded-2xl p-5"><h2 className="text-lg font-semibold">Invoices</h2>{invoices.length ? <div className="mt-3 space-y-2">{invoices.map((invoice) => <div key={invoice.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-white/10 p-3 text-sm"><div><p className="font-medium">{invoice.invoice_number} · {invoice.status}</p><a href={'/contractor/invoices/' + invoice.id} className="mt-1 inline-block text-xs text-amber-200">View / print invoice</a><p className="mt-1 text-xs text-white/45">{invoice.period_start} — {invoice.period_end}{invoice.due_at ? ` · due ${invoice.due_at.slice(0, 10)}` : ''}</p></div><p className="font-medium">{money(invoice.total_cents, invoice.currency)}</p></div>)}</div> : <p className="mt-3 text-sm text-white/45">No invoices have been issued.</p>}</div><div className="glass rounded-2xl p-5"><h2 className="text-lg font-semibold">Recent ledger entries</h2>{ledger.length ? <div className="mt-3 space-y-2">{ledger.slice(0, 12).map((entry) => <div key={entry.id} className="flex justify-between gap-3 border-b border-white/[.06] pb-2 text-sm"><div><p>{entry.description}</p><p className="mt-1 text-[11px] text-white/40">{entry.transaction_type.replaceAll('_', ' ')} · {new Date(entry.created_at).toLocaleDateString()}</p></div><p>{money(entry.amount_cents, entry.currency)}</p></div>)}</div> : <p className="mt-3 text-sm text-white/45">No billing entries yet.</p>}</div></section>
  </div></main>
}

function Metric({ label, value }: { label: string; value: string | number }) { return <div className="glass rounded-2xl p-4"><p className="text-[11px] uppercase tracking-wider text-white/40">{label}</p><p className="mt-2 text-xl font-semibold text-amber-200">{value}</p></div> }

function ChangePassword() {
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/contractor/password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not change password.')
      setPassword(''); setNotice('Password changed.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not change password.') }
    finally { setBusy(false) }
  }
  return <details className="relative"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white/70"><LockKeyhole size={15} /> Password</summary><form onSubmit={submit} className="absolute right-0 z-10 mt-2 w-72 rounded-xl border border-white/15 bg-[#11151b] p-3 shadow-xl"><label className="text-xs text-white/50">New password (12+ characters)<input required minLength={12} maxLength={128} type="password" autoComplete="new-password" className="mt-1 w-full" value={password} onChange={(event) => setPassword(event.target.value)} /></label><button disabled={busy} className="mt-2 rounded-lg bg-[#ff9a21] px-3 py-2 text-xs font-semibold text-black">Change password</button>{notice && <p role="status" className="mt-2 text-xs text-amber-100">{notice}</p>}</form></details>
}
