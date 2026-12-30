'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Lead } from '@/lib/leads'

type Recipient = { id: string; label: string; email: string; recipient_type: 'team' | 'contractor'; is_active: boolean }
type Job = { id: string; lead_id: string; recipient_label: string; recipient_email: string; recipient_type: string; email_type: string; status: string; attempt_count: number; last_error: string | null; created_at: string; leads: { name: string; job_type: string; zip: string } | { name: string; job_type: string; zip: string }[] | null }

export function LeadEmailRouting({ leads }: { leads: Lead[] }) {
  const [recipients, setRecipients] = useState<Recipient[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [configured, setConfigured] = useState(false)
  const [providerReason, setProviderReason] = useState('')
  const [label, setLabel] = useState('')
  const [email, setEmail] = useState('')
  const [type, setType] = useState<'team' | 'contractor'>('team')
  const [leadId, setLeadId] = useState('')
  const [recipientId, setRecipientId] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const response = await fetch('/api/inbox/email-routing', { cache: 'no-store' })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(result.error || 'Email routing could not be loaded.')
    setRecipients(result.recipients ?? [])
    setJobs(result.jobs ?? [])
    setConfigured(Boolean(result.provider?.configured))
    setProviderReason(result.provider?.reason || '')
  }, [])

  useEffect(() => { void refresh().catch((error) => setNotice(error instanceof Error ? error.message : 'Email routing could not be loaded.')) }, [refresh])

  async function addRecipient(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/inbox/email-routing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ label, email, recipient_type: type }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Recipient could not be saved.')
      setLabel(''); setEmail(''); setNotice('Email recipient saved.'); await refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Recipient could not be saved.') }
    finally { setBusy(false) }
  }

  async function toggleRecipient(recipient: Recipient) {
    setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/inbox/email-routing', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: recipient.id, is_active: !recipient.is_active }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Recipient could not be updated.')
      await refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Recipient could not be updated.') }
    finally { setBusy(false) }
  }

  async function forward() {
    if (!leadId || !recipientId) return
    setBusy(true); setNotice('')
    try {
      const response = await fetch(`/api/inbox/leads/${leadId}/forward`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ recipient_id: recipientId }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Forward could not be queued.')
      setNotice(result.message); await refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Forward could not be queued.') }
    finally { setBusy(false) }
  }

  const contractors = recipients.filter((recipient) => recipient.recipient_type === 'contractor' && recipient.is_active)
  const eligibleLeads = leads.filter((lead) => Boolean(lead.sharing_consent_at))

  return <section id="email-routing" className="glass mt-4 scroll-mt-4 rounded-2xl p-5" aria-labelledby="email-routing-title">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="kicker">Current lead workflow</p><h2 id="email-routing-title" className="mt-1 text-xl font-semibold">Email routing</h2><p className="mt-1 text-sm text-white/50">New requests go to active team addresses. Contractor emails are sent only when your team chooses a lead and forwards it.</p></div><span className={`rounded-full border px-3 py-1 text-xs ${configured ? 'border-emerald-300/30 text-emerald-200' : 'border-amber-300/30 text-amber-200'}`}>{configured ? 'Resend configured' : 'Resend setup needed'}</span></div>
    <p className="mt-3 rounded-xl border border-amber-300/15 bg-amber-300/[.04] p-3 text-xs leading-5 text-amber-100/75">{providerReason} Saving or queuing an email does not mean it was delivered.</p>
    <form onSubmit={addRecipient} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_150px_auto]">
      <label className="text-xs text-white/50">Recipient label<input required minLength={2} maxLength={120} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Operations team" className="mt-1 w-full rounded-xl border border-white/15 bg-[#101318] px-3 py-2.5 text-sm text-white" /></label>
      <label className="text-xs text-white/50">Email address<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="team@example.com" className="mt-1 w-full rounded-xl border border-white/15 bg-[#101318] px-3 py-2.5 text-sm text-white" /></label>
      <label className="text-xs text-white/50">Use for<select value={type} onChange={(event) => setType(event.target.value as 'team' | 'contractor')} className="mt-1 w-full"><option value="team">New lead alerts</option><option value="contractor">Manual forwards</option></select></label>
      <button disabled={busy} className="self-end rounded-xl bg-amber-300 px-4 py-2.5 text-sm font-semibold text-[#131313] disabled:opacity-50">Add email</button>
    </form>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">{recipients.map((recipient) => <div key={recipient.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{recipient.label} <span className="text-xs text-white/35">· {recipient.recipient_type === 'team' ? 'new lead alerts' : 'manual forwarding'}</span></p><p className="truncate text-xs text-white/50">{recipient.email}</p></div><button type="button" disabled={busy} onClick={() => void toggleRecipient(recipient)} className="shrink-0 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs disabled:opacity-50">{recipient.is_active ? 'Active · pause' : 'Paused · activate'}</button></div>)}</div>
    <div className="mt-5 border-t border-white/10 pt-4"><h3 className="font-medium">Forward a lead to a contractor</h3><p className="mt-1 text-xs text-white/45">Only requests with homeowner sharing consent can be forwarded. Contractor addresses do not receive automatic alerts.</p><div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><select value={leadId} onChange={(event) => setLeadId(event.target.value)}><option value="">Choose a consented lead</option>{eligibleLeads.map((lead) => <option key={lead.id} value={lead.id}>{lead.name} · {lead.job_type} · {lead.zip}</option>)}</select><select value={recipientId} onChange={(event) => setRecipientId(event.target.value)}><option value="">Choose contractor email</option>{contractors.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.label} · {recipient.email}</option>)}</select><button type="button" disabled={busy || !leadId || !recipientId} onClick={() => void forward()} className="rounded-xl border border-amber-300/40 px-4 py-2 text-sm text-amber-100 disabled:opacity-40">Queue forward</button></div></div>
    {notice && <p role="status" className="mt-3 text-sm text-amber-100">{notice}</p>}
    <div className="mt-5 border-t border-white/10 pt-4"><h3 className="font-medium">Recent email activity</h3>{jobs.length ? <div className="mt-2 space-y-2">{jobs.slice(0, 12).map((job) => { const lead = Array.isArray(job.leads) ? job.leads[0] : job.leads; return <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs"><span>{job.email_type === 'manual_forward' ? 'Forward' : 'New lead'} · {lead?.name || 'Lead'} · {job.recipient_email}</span><span className={job.status === 'sent' ? 'text-emerald-200' : job.status === 'failed' ? 'text-red-200' : 'text-amber-100'}>{job.status}{job.attempt_count ? ` · attempt ${job.attempt_count}` : ''}</span>{job.last_error && <span className="basis-full text-red-200/70">{job.last_error}</span>}</div> })}</div> : <p className="mt-2 text-sm text-white/40">No email jobs yet.</p>}</div>
  </section>
}
