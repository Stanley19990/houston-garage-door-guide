'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Download, Inbox, LogOut, Phone, RefreshCw } from 'lucide-react'
import { ContractorManager } from '@/components/contractor-manager'
import { ContractorPricingManager } from '@/components/contractor-pricing-manager'
import { CallLogForm } from '@/components/call-log-form'
import { NotificationQueue } from '@/components/notification-queue'
import { ContractorAccessManager } from '@/components/contractor-access-manager'
import { BillingDashboard } from '@/components/billing-dashboard'
import { AdminAccessManager } from '@/components/admin-access-manager'
import { HomeownerConfirmationLink } from '@/components/homeowner-confirmation-link'
import type { Lead, LeadStatus } from '@/lib/leads'

const STATUSES: LeadStatus[] = ['new', 'qualifying', 'qualified', 'unassigned', 'assigned', 'contacted', 'in_progress', 'scheduled', 'serviced', 'completed', 'quoted', 'sold', 'lost', 'cancelled', 'unqualified', 'spam']
const SERVICE_CODES: Record<string, string> = {
  'Garage Door Repair': 'garage_door_repair', 'Garage Door Installation': 'garage_door_installation',
  'Garage Door Replacement': 'garage_door_replacement', 'Garage Door Opener Repair': 'opener_repair',
  'Garage Door Opener Installation': 'opener_installation', 'Garage Door Opener Motor Replacement': 'opener_motor_replacement',
  'Broken Spring Repair': 'spring_repair', 'Cable Repair': 'cable_repair',
  'Track and Roller Repair': 'track_roller_repair', 'Garage Door Maintenance': 'maintenance',
  'Commercial Garage Door Service': 'commercial_service', Other: 'other',
}
type ContractorOption = { id: string; company_name: string; status: string; assignment_status: string; contractor_services: { service_code: string; is_active: boolean }[]; contractor_service_areas: { zip_code: string; is_active: boolean }[] }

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
  const [contractors, setContractors] = useState<ContractorOption[]>([])
  const [assignmentChoices, setAssignmentChoices] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    setLeads(initialLeads)
  }, [initialLeads])

  useEffect(() => {
    let active = true
    void fetch('/api/inbox/contractors').then(async (response) => {
      if (!response.ok) return null
      return response.json()
    }).then((result) => { if (active && result?.ok) setContractors(result.contractors ?? []) }).catch(() => null)
    return () => { active = false }
  }, [])

  const stats = useMemo(
    () => ({
      total: leads.length,
      fresh: leads.filter((lead) => lead.status === 'new').length,
      qualified: leads.filter((lead) => lead.qualification_status === 'qualified').length,
      unassigned: leads.filter((lead) => lead.qualification_status === 'qualified' && !lead.lead_assignments?.some((assignment) => ['pending_notification', 'notified', 'acknowledged', 'accepted'].includes(assignment.status))).length,
      awaiting: leads.filter((lead) => lead.lead_assignments?.some((assignment) => ['pending_notification', 'notified', 'acknowledged'].includes(assignment.status))).length,
      emergency: leads.filter((lead) => lead.urgency === 'Emergency' && lead.status !== 'spam').length,
      accepted: leads.filter((lead) => lead.lead_assignments?.some((assignment) => assignment.status === 'accepted')).length,
      sold: leads.filter((lead) => lead.status === 'sold').length,
    }),
    [leads],
  )
  const visibleLeads = useMemo(() => {
    const query = search.trim().toLowerCase()
    return leads.filter((lead) => {
      const matchesQuery = !query || [lead.name, lead.phone, lead.email ?? '', lead.zip, lead.city ?? '', lead.job_type, lead.message ?? ''].some((value) => value.toLowerCase().includes(query))
      return matchesQuery && (statusFilter === 'all' || lead.status === statusFilter)
    })
  }, [leads, search, statusFilter])
  const followUps = useMemo(() => leads.filter((lead) => {
    const active = lead.lead_assignments?.find((assignment) => ['pending_notification', 'notified', 'acknowledged', 'accepted'].includes(assignment.status))
    const overdue = active?.expires_at && new Date(active.expires_at).getTime() < Date.now() && ['pending_notification', 'notified', 'acknowledged'].includes(active.status)
    const noMatch = lead.qualification_status === 'qualified' && !active
    return lead.urgency === 'Emergency' || overdue || noMatch
  }).sort((a, b) => Number(b.urgency === 'Emergency') - Number(a.urgency === 'Emergency') || new Date(a.created_at).getTime() - new Date(b.created_at).getTime()).slice(0, 8), [leads])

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

  async function assignLead(leadId: string) {
    const contractorId = assignmentChoices[leadId]
    if (!contractorId) return
    setBusyId(leadId); setNotice(null)
    try {
      const response = await fetch('/api/inbox/assignments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lead_id: leadId, contractor_id: contractorId }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Assignment failed.')
      setNotice('Lead assigned. The contractor notification is pending provider configuration; no message was sent.')
      router.refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not assign lead.') }
    finally { setBusyId(null) }
  }

  async function recordContractorResponse(assignmentId: string, response: 'accepted' | 'rejected') {
    const reason = response === 'rejected' ? window.prompt('Reason the contractor gave for declining this lead:')?.trim() ?? '' : ''
    if (response === 'rejected' && reason.length < 3) return
    setBusyId(assignmentId); setNotice(null)
    try {
      const result = await fetch(`/api/inbox/assignments/${assignmentId}/response`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ response, reason }),
      })
      const body = await result.json().catch(() => ({}))
      if (!result.ok) throw new Error(body.error || 'Could not record response.')
      setNotice(response === 'accepted' ? 'Contractor acceptance recorded. Billing follows the configured contractor pricing trigger; this does not collect payment.' : 'Contractor decline recorded. The lead is available for a new assignment.')
      router.refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not record contractor response.') }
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
            <Link href="/contractor/login" className="mt-3 inline-flex text-xs text-amber-200 hover:underline">Open contractor portal sign-in</Link>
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

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            ['Total leads', stats.total],
            ['New', stats.fresh],
            ['Qualified', stats.qualified],
            ['Unassigned', stats.unassigned],
            ['Awaiting response', stats.awaiting],
            ['Emergency', stats.emergency],
            ['Accepted', stats.accepted],
            ['Sold', stats.sold],
          ].map(([label, value]) => (
            <div key={label} className="glass rounded-2xl p-4">
              <p className="text-xs uppercase tracking-[.14em] text-white/40">{label}</p>
              <p className="mt-2 text-3xl font-semibold text-amber-300">{value}</p>
            </div>
          ))}
        </div>

        <nav aria-label="Operations dashboard sections" className="mt-4 flex flex-wrap gap-2 text-xs">
          {[["Lead queue", '#lead-queue'], ['Contractors', '#contractors'], ['Admin access', '#admin-access'], ['Contractor access', '#contractor-access'], ['Pricing', '#pricing'], ['Billing', '#billing'], ['Notifications', '#notifications']].map(([label, href]) => <a key={href} href={href} className="rounded-lg border border-white/12 px-3 py-2 text-white/65 hover:border-amber-300/40 hover:text-amber-100">{label}</a>)}
        </nav>

        <section className="glass mt-4 rounded-2xl p-4" aria-labelledby="follow-up-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="follow-up-title" className="font-semibold">Priority follow-up</h2><p className="text-xs text-white/40">Emergency requests, expired response targets, and qualified leads without an active assignment</p></div>
          {followUps.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{followUps.map((lead) => { const overdue = lead.lead_assignments?.some((assignment) => ['pending_notification', 'notified', 'acknowledged'].includes(assignment.status) && assignment.expires_at && new Date(assignment.expires_at).getTime() < Date.now()); return <a key={lead.id} href={`#lead-${lead.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2 text-sm hover:border-amber-300/30"><span className="truncate">{lead.name} · {lead.job_type} · ZIP {lead.zip}</span><span className="shrink-0 text-xs text-amber-200">{lead.urgency === 'Emergency' ? 'Emergency' : overdue ? 'Overdue' : 'Unassigned'}</span></a> })}</div> : <p className="mt-3 text-sm text-white/45">No urgent follow-ups in the loaded leads.</p>}
        </section>

        <div id="contractors"><ContractorManager /></div>
        <div id="admin-access"><AdminAccessManager /></div>
        <div id="contractor-access"><ContractorAccessManager /></div>
        <div id="pricing"><ContractorPricingManager /></div>
        <div id="billing"><BillingDashboard /></div>
        <div id="notifications"><NotificationQueue /></div>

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

        <div id="lead-queue" className="mt-8 grid scroll-mt-4 gap-3 sm:grid-cols-[1fr_auto]"><label className="text-xs text-white/50">Search leads<input className="mt-1 w-full rounded-xl border border-white/15 bg-[#101318] px-4 py-3 text-sm text-white" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, phone, ZIP, service, or details"/></label><label className="text-xs text-white/50">Lead status<select className="mt-1 w-full min-w-44" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{STATUSES.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></label></div>

        {visibleLeads.length === 0 ? (
          <div className="mt-8 flex items-center justify-center rounded-3xl border border-dashed border-white/15 bg-white/[.02] px-6 py-16 text-center">
            <div className="max-w-md">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-white/10 bg-[#101318] text-amber-400">
                <Inbox size={23} aria-hidden="true" />
              </span>
              <h2 className="mt-5 text-xl font-semibold">{leads.length === 0 ? 'No leads yet' : 'No matching leads'}</h2>
              <p className="mt-2 text-sm leading-6 text-white/55">
                {leads.length === 0 ? 'When a homeowner submits a service request, it will appear here with their contact information, ZIP, and requested work.' : 'Try a different search or status filter.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {visibleLeads.map((lead) => (
              <article key={lead.id} id={`lead-${lead.id}`} className="glass scroll-mt-4 rounded-2xl p-5">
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
                    {lead.qualification_status && <p className="mt-2 text-xs text-white/50">Qualification: <span className="text-white/75">{lead.qualification_status}</span>{lead.qualification_reason ? ` · ${lead.qualification_reason}` : ''}</p>}
                    {!!lead.lead_assignments?.length && <div className="mt-2 space-y-2 text-xs text-white/55">{lead.lead_assignments.map((assignment) => <div key={assignment.id}><p>Assignment {assignment.assignment_sequence}: {assignment.contractors?.[0]?.company_name || 'Contractor'} · {assignment.status}{assignment.agreed_price_cents !== undefined && assignment.agreed_currency && assignment.billing_trigger ? ` · agreed rate ${(assignment.agreed_price_cents / 100).toLocaleString('en-US', { style: 'currency', currency: assignment.agreed_currency })} (${assignment.billing_trigger.replaceAll('_', ' ')})` : ''}{assignment.expires_at ? ` · response target ${when(assignment.expires_at)}` : ''}</p>{['pending_notification', 'notified', 'acknowledged'].includes(assignment.status) && <div className="mt-1 flex flex-wrap gap-2"><span className="self-center text-white/40">Record a response confirmed by phone or another operator channel:</span><button type="button" disabled={busyId === assignment.id} onClick={() => void recordContractorResponse(assignment.id, 'accepted')} className="rounded-md border border-emerald-300/25 px-2 py-1 text-emerald-200 disabled:opacity-40">Accepted</button><button type="button" disabled={busyId === assignment.id} onClick={() => void recordContractorResponse(assignment.id, 'rejected')} className="rounded-md border border-red-300/25 px-2 py-1 text-red-200 disabled:opacity-40">Declined</button></div>}</div>)}</div>}
                    <p className="mt-1 text-sm text-white/50">{lead.service_address ? `${lead.service_address}, ` : ''}{lead.city || 'Houston'} {lead.zip}</p>
                    {lead.message && <p className="mt-2 text-sm leading-6 text-white/65">“{lead.message}”</p>}
                    {lead.issue_answers && Object.entries(lead.issue_answers).filter(([, answer]) => answer).length > 0 && <ul className="mt-2 space-y-1 text-xs text-white/50">{Object.entries(lead.issue_answers).filter(([, answer]) => answer).map(([question, answer]) => <li key={question}>{question} <span className="text-white/75">{answer}</span></li>)}</ul>}
                    {lead.additional_instructions && <p className="mt-2 text-sm text-white/55">Instructions: {lead.additional_instructions}</p>}
                    {lead.qualification_status === 'duplicate' && lead.duplicate_of && <p className="mt-2 text-xs text-amber-200">Potential duplicate of request {lead.duplicate_of.slice(0, 8).toUpperCase()}; operator review required.</p>}
                    {!!lead.activity?.length && <details className="mt-3 text-xs text-white/50"><summary className="cursor-pointer text-white/65">Activity history ({lead.activity.length})</summary><ul className="mt-2 space-y-2 border-l border-white/10 pl-3">{lead.activity.map((event) => <li key={event.id}><span className="text-amber-200">{event.activity_type}</span> · {event.description}<span className="ml-2 text-white/35">{when(event.created_at)}</span></li>)}</ul></details>}
                    <CallLogForm leadId={lead.id} assignmentId={lead.lead_assignments?.find((assignment) => ['pending_notification', 'notified', 'acknowledged', 'accepted'].includes(assignment.status))?.id} onSaved={() => router.refresh()} />
                    {lead.qualification_status === 'qualified' && !lead.lead_assignments?.some((assignment) => ['pending_notification', 'notified', 'acknowledged', 'accepted'].includes(assignment.status)) && <div className="mt-3 flex flex-wrap items-center gap-2"><select aria-label={`Contractor for ${lead.name}`} className="min-w-48" value={assignmentChoices[lead.id] || ''} onChange={(event) => setAssignmentChoices((choices) => ({ ...choices, [lead.id]: event.target.value }))}><option value="">Select eligible contractor</option>{contractors.filter((contractor) => contractor.status === 'active' && contractor.assignment_status === 'enabled' && contractor.contractor_services.some((service) => service.is_active && service.service_code === SERVICE_CODES[lead.job_type]) && contractor.contractor_service_areas.some((area) => area.is_active && area.zip_code === lead.zip)).map((contractor) => <option key={contractor.id} value={contractor.id}>{contractor.company_name}</option>)}</select><button type="button" disabled={busyId === lead.id || !assignmentChoices[lead.id]} onClick={() => void assignLead(lead.id)} className="rounded-lg border border-amber-300/40 px-3 py-2 text-xs text-amber-200 disabled:opacity-40">Assign manually</button></div>}
                    <p className="mt-2 text-sm text-amber-200">Preferred: {lead.preferred_date || 'No date'} · {lead.preferred_window || 'No time window'} — {lead.appointment_status || 'pending'} confirmation</p>
                    {['serviced', 'completed'].includes(lead.status) && lead.lead_assignments?.some((assignment) => assignment.status === 'accepted') && <HomeownerConfirmationLink leadId={lead.id} state={lead.homeowner_completion_status} />}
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
