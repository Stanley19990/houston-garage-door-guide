'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Download, Inbox, LogOut, Phone, RefreshCw } from 'lucide-react'
import type { Lead, LeadStatus } from '@/lib/leads'

const STATUSES: LeadStatus[] = ['new', 'contacted', 'quoted', 'sold', 'spam']

function urgencyClass(urgency: string) {
  if (urgency === 'Emergency') return 'border-red-400/40 bg-red-400/10 text-red-300'
  if (urgency === 'This week' || urgency === 'Within this week' || urgency === 'As soon as possible') return 'border-amber-400/40 bg-amber-400/10 text-amber-300'
  return 'border-white/15 bg-white/5 text-white/60'
}

function when(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

export function LeadInboxShell({
  initialLeads,
  loadError = null,
}: {
  initialLeads: Lead[]
  loadError?: string | null
}) {
  const router = useRouter()
  const [leads, setLeads] = useState<Lead[]>(initialLeads)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  useEffect(() => {
    setLeads(initialLeads)
  }, [initialLeads])

  const stats = useMemo(
    () => ({
      total: leads.length,
      fresh: leads.filter((lead) => lead.status === 'new').length,
      emergency: leads.filter((lead) => lead.urgency === 'Emergency' && lead.status !== 'spam').length,
      sold: leads.filter((lead) => lead.status === 'sold').length,
    }),
    [leads],
  )

  async function updateStatus(id: string, status: LeadStatus) {
    const previous = leads
    setLeads((current) => current.map((lead) => (lead.id === id ? { ...lead, status } : lead)))
    setBusyId(id)
    setNotice(null)
    try {
      const res = await fetch('/api/inbox/leads', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) throw new Error('update failed')
    } catch {
      setLeads(previous)
      setNotice('Could not save that status change. Try again.')
    } finally {
      setBusyId(null)
    }
  }

  async function signOut() {
    setSigningOut(true)
    await fetch('/api/inbox/logout', { method: 'POST' }).catch(() => null)
    router.replace('/lead-inbox/login')
    router.refresh()
  }

  async function updateLead(id: string, values: Record<string, string>) {
    setBusyId(id)
    setNotice(null)
    try {
      const res = await fetch('/api/inbox/leads', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...values }) })
      if (!res.ok) throw new Error('update failed')
      setLeads((current) => current.map((lead) => lead.id === id ? { ...lead, ...values } : lead))
    } catch { setNotice('Could not save that lead update. Try again.') }
    finally { setBusyId(null) }
  }

  return (
    <main className="min-h-screen bg-[#0a0c10] text-[#f6f5f2]">
      <div className="mx-auto w-full max-w-6xl px-5 py-8 md:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/" className="inline-flex items-center gap-2 text-xs text-white/45 transition hover:text-white">
              <ArrowLeft size={14} aria-hidden="true" /> Back to the guide
            </Link>
            <p className="kicker mt-6">Operations</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-tight">Lead inbox</h1>
            <p className="mt-2 text-sm text-white/50">Quote requests submitted through Houston Garage Door Guide.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.refresh()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 px-3.5 py-2 text-sm text-white/70 transition hover:border-white/30 hover:text-white"
            >
              <RefreshCw size={15} aria-hidden="true" /> Refresh
            </button>
            <a
              href="/api/inbox/export"
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 px-3.5 py-2 text-sm text-white/70 transition hover:border-white/30 hover:text-white"
            >
              <Download size={15} aria-hidden="true" /> Export CSV
            </a>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 px-3.5 py-2 text-sm text-white/70 transition hover:border-white/30 hover:text-white disabled:opacity-50"
            >
              <LogOut size={15} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Total leads', stats.total],
            ['New', stats.fresh],
            ['Emergency', stats.emergency],
            ['Sold', stats.sold],
          ].map(([label, value]) => (
            <div key={label} className="glass rounded-2xl p-4">
              <p className="text-xs uppercase tracking-[.14em] text-white/40">{label}</p>
              <p className="mt-2 text-3xl font-semibold text-amber-300">{value}</p>
            </div>
          ))}
        </div>

        {loadError && (
          <div role="alert" className="mt-6 rounded-2xl border border-red-400/30 bg-red-400/[.08] p-4 text-sm leading-6 text-red-200">
            Could not load leads: {loadError}
          </div>
        )}
        {notice && (
          <div role="status" className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-400/[.08] p-4 text-sm text-amber-200">
            {notice}
          </div>
        )}

        {leads.length === 0 ? (
          <div className="mt-8 flex items-center justify-center rounded-3xl border border-dashed border-white/15 bg-white/[.02] px-6 py-16 text-center">
            <div className="max-w-md">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/10 bg-[#101318] text-amber-400">
                <Inbox size={23} aria-hidden="true" />
              </span>
              <h2 className="mt-5 text-xl font-semibold">No leads yet</h2>
              <p className="mt-2 text-sm leading-6 text-white/55">
                When a homeowner submits the quote form, it will appear here instantly with their phone number, ZIP, and the job they need.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-8 flex flex-col gap-3">
            {leads.map((lead) => (
              <article key={lead.id} className="glass rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">{lead.name}</h2>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${urgencyClass(lead.urgency)}`}>
                        {lead.urgency}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/60">
                      <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1.5 text-amber-300 hover:underline">
                        <Phone size={14} aria-hidden="true" /> {lead.phone}
                      </a>
                      {lead.email && (
                        <a href={`mailto:${lead.email}`} className="hover:underline">
                          {lead.email}
                        </a>
                      )}
                      <span>ZIP {lead.zip}</span>
                    </div>
                    <p className="mt-3 text-sm font-medium text-white/80">{lead.job_type}</p>
                    <p className="mt-1 text-sm text-white/50">{lead.service_address ? `${lead.service_address}, ` : ''}{lead.city || 'Houston'} {lead.zip}</p>
                    {lead.message && <p className="mt-2 text-sm leading-6 text-white/65">“{lead.message}”</p>}
                    {lead.issue_answers && Object.entries(lead.issue_answers).filter(([, answer]) => answer).length > 0 && <ul className="mt-2 space-y-1 text-xs text-white/50">{Object.entries(lead.issue_answers).filter(([, answer]) => answer).map(([question, answer]) => <li key={question}>{question} <span className="text-white/75">{answer}</span></li>)}</ul>}
                    {lead.additional_instructions && <p className="mt-2 text-sm text-white/55">Instructions: {lead.additional_instructions}</p>}
                    <p className="mt-2 text-sm text-amber-200">Preferred: {lead.preferred_date || 'No date'} · {lead.preferred_window || 'No time window'} — {lead.appointment_status || 'pending'} confirmation</p>
                    {!!lead.photo_urls?.length && <div className="mt-3 flex flex-wrap gap-2">{lead.photo_urls.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-white/15"><img src={url} alt={`Customer photo ${index + 1}`} className="h-24 w-24 object-cover" /></a>)}</div>}
                    <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
                      <textarea aria-label={`Internal notes for ${lead.name}`} placeholder="Private internal notes" className="min-h-16 rounded-xl border border-white/10 bg-black/20 p-3 text-sm" value={noteDrafts[lead.id] ?? lead.notes ?? ''} onChange={(event) => setNoteDrafts((drafts) => ({ ...drafts, [lead.id]: event.target.value }))} />
                      <button type="button" disabled={busyId === lead.id} onClick={() => void updateLead(lead.id, { notes: noteDrafts[lead.id] ?? lead.notes ?? '' })} className="rounded-xl border border-white/15 px-4 py-2 text-sm hover:border-amber-400 disabled:opacity-50">Save notes</button>
                    </div>
                    <p className="mt-3 text-xs text-white/35">
                      {when(lead.created_at)}
                      {lead.source_path ? ` · ${lead.source_path}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                    <span className="text-right text-[11px] uppercase tracking-[.14em] text-white/35">Status</span>
                    <select
                      aria-label={`Status for ${lead.name}`}
                      value={lead.status}
                      disabled={busyId === lead.id}
                      onChange={(event) => updateStatus(lead.id, event.target.value as LeadStatus)}
                      className="min-w-36 py-2 text-sm"
                    >
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    <label className="mt-2 text-[11px] uppercase tracking-[.14em] text-white/35">Appointment</label>
                    <select aria-label={`Appointment confirmation for ${lead.name}`} value={lead.appointment_status || 'pending'} disabled={busyId === lead.id} onChange={(event) => void updateLead(lead.id, { appointment_status: event.target.value })} className="min-w-36 py-2 text-sm">
                      {['pending', 'confirmed', 'declined'].map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-white/35">
          Private inbox · Not indexed · Everything here is stored in your own Supabase project.
        </footer>
      </div>
    </main>
  )
}
