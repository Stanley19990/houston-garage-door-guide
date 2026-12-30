'use client'

import { useCallback, useEffect, useState } from 'react'

const SERVICE_OPTIONS: [string, string][] = [
  ['garage_door_repair', 'Garage Door Repair'], ['garage_door_installation', 'Garage Door Installation'],
  ['garage_door_replacement', 'Garage Door Replacement'], ['opener_repair', 'Opener Repair'],
  ['opener_installation', 'Opener Installation'], ['opener_motor_replacement', 'Opener Motor Replacement'],
  ['spring_repair', 'Broken Spring Repair'], ['cable_repair', 'Cable Repair'],
  ['track_roller_repair', 'Track and Roller Repair'], ['maintenance', 'Maintenance'],
  ['commercial_service', 'Commercial Service'], ['other', 'Other'],
]

type Contractor = {
  id: string; company_name: string; legal_business_name: string | null; contact_person: string; email: string; phone: string; alternate_phone: string | null; website: string | null; business_address: string | null; city: string; state: string; postal_code: string | null
  status: 'active' | 'inactive' | 'suspended'; assignment_status: 'enabled' | 'paused'
  assignment_priority: number; lead_capacity: number; billing_period: 'weekly' | 'monthly'; payment_terms_days: number; notify_email: boolean; notify_sms: boolean
  contractor_services: { service_code: string; service_name: string; is_active: boolean }[]
  contractor_service_areas: { zip_code: string; is_active: boolean; priority: number }[]
  performance?: { total: number; pending: number; accepted: number; rejected: number; expired: number; completed: number; acceptance_rate_percent: number | null }
}

const blank = { company_name: '', legal_business_name: '', contact_person: '', email: '', phone: '', alternate_phone: '', website: '', business_address: '', city: 'Houston', state: 'TX', postal_code: '', service_codes: [] as string[], zip_text: '', assignment_priority: '100', lead_capacity: '10', billing_period: 'weekly', payment_terms_days: '7', notify_email: true, notify_sms: false, status: 'inactive', assignment_status: 'paused' }

export function ContractorManager() {
  const [contractors, setContractors] = useState<Contractor[]>([])
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/inbox/contractors', { cache: 'no-store' })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not load contractors.')
      setContractors(result.contractors ?? [])
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load contractors.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true); setError(''); setNotice('')
    const zipCodes = [...new Set(form.zip_text.split(/[\s,]+/).map((zip) => zip.trim()).filter(Boolean))]
    const status = form.status
    const assignmentStatus = status === 'active' ? form.assignment_status : 'paused'
    if (status === 'active' && (!form.service_codes.length || !zipCodes.length)) {
      setError('Add at least one service and ZIP code before activation.')
      setSaving(false)
      return
    }
    const body = {
      company_name: form.company_name, legal_business_name: form.legal_business_name, contact_person: form.contact_person, email: form.email, phone: form.phone, alternate_phone: form.alternate_phone, website: form.website, business_address: form.business_address, city: form.city, state: form.state, postal_code: form.postal_code,
      service_codes: form.service_codes, zip_codes: zipCodes, assignment_priority: Number(form.assignment_priority), lead_capacity: Number(form.lead_capacity),
      billing_period: form.billing_period, payment_terms_days: Number(form.payment_terms_days), notify_email: form.notify_email, notify_sms: form.notify_sms, status, assignment_status: assignmentStatus,
    }
    try {
      if (editing) {
        const profileResponse = await fetch(`/api/inbox/contractors/${editing}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
          company_name: body.company_name, legal_business_name: body.legal_business_name, contact_person: body.contact_person, email: body.email, phone: body.phone, alternate_phone: body.alternate_phone, website: body.website, business_address: body.business_address, city: body.city, state: body.state, postal_code: body.postal_code,
          assignment_priority: body.assignment_priority, lead_capacity: body.lead_capacity,
          billing_period: body.billing_period, payment_terms_days: body.payment_terms_days, notify_email: body.notify_email, notify_sms: body.notify_sms,
        }) })
        const profileResult = await profileResponse.json().catch(() => ({}))
        if (!profileResponse.ok) throw new Error(profileResult.error || 'Could not update contractor.')
        const coverageResponse = await fetch(`/api/inbox/contractors/${editing}/coverage`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ service_codes: body.service_codes, zip_codes: body.zip_codes }) })
        const coverageResult = await coverageResponse.json().catch(() => ({}))
        if (!coverageResponse.ok) throw new Error(coverageResult.error || 'Profile saved, but service coverage did not update.')
        const activeResponse = await fetch(`/api/inbox/contractors/${editing}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status, assignment_status: body.assignment_status }) })
        const activeResult = await activeResponse.json().catch(() => ({}))
        if (!activeResponse.ok) throw new Error(activeResult.error || 'Coverage saved, but assignment status did not update.')
        setNotice('Contractor updated.')
      } else {
        const response = await fetch('/api/inbox/contractors', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.error || 'Could not create contractor.')
        setNotice('Contractor created. Confirm the agreed rates before assigning billable leads.')
      }
      setForm(blank); setEditing(null); await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save contractor.') }
    finally { setSaving(false) }
  }

  function edit(contractor: Contractor) {
    setEditing(contractor.id)
    setForm({
      company_name: contractor.company_name, legal_business_name: contractor.legal_business_name || '', contact_person: contractor.contact_person, email: contractor.email, phone: contractor.phone,
      alternate_phone: contractor.alternate_phone || '', website: contractor.website || '', business_address: contractor.business_address || '', city: contractor.city, state: contractor.state, postal_code: contractor.postal_code || '',
      service_codes: contractor.contractor_services.filter((service) => service.is_active).map((service) => service.service_code),
      zip_text: contractor.contractor_service_areas.filter((area) => area.is_active).map((area) => area.zip_code).join(', '),
      assignment_priority: String(contractor.assignment_priority), lead_capacity: String(contractor.lead_capacity),
      billing_period: contractor.billing_period, payment_terms_days: String(contractor.payment_terms_days),
      notify_email: contractor.notify_email, notify_sms: contractor.notify_sms,
      status: contractor.status, assignment_status: contractor.assignment_status,
    })
    setNotice('Editing contractor profile and coverage. Save to apply the changes.')
  }

  async function toggleAssignment(contractor: Contractor) {
    setError(''); setNotice('')
    const paused = contractor.assignment_status === 'enabled'
    const response = await fetch(`/api/inbox/contractors/${contractor.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ assignment_status: paused ? 'paused' : 'enabled' }) })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) setError(result.error || 'Could not update contractor assignment status.')
    else { setNotice(paused ? 'New assignments paused.' : 'New assignments enabled.'); await refresh() }
  }

  async function toggleStatus(contractor: Contractor) {
    setError(''); setNotice('')
    const nextStatus = contractor.status === 'active' ? 'inactive' : 'active'
    const response = await fetch(`/api/inbox/contractors/${contractor.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: nextStatus }) })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) setError(result.error || 'Could not update contractor status.')
    else { setNotice(nextStatus === 'active' ? 'Contractor reactivated. Resume assignments separately when ready.' : 'Contractor deactivated and new assignments paused.'); await refresh() }
  }

  const control = 'mt-1 w-full rounded-xl border border-white/15 bg-[#101318] px-3 py-2.5 text-sm text-white'
  return <section className="glass mt-8 rounded-3xl p-5 sm:p-7" aria-labelledby="contractor-manager-heading">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="kicker">Operations setup</p><h2 id="contractor-manager-heading" className="mt-2 text-2xl font-semibold">Contractors</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Configure service and ZIP coverage, routing priority, and lead capacity. No provider is activated without the details entered here.</p></div><button type="button" onClick={() => void refresh()} className="rounded-xl border border-white/15 px-4 py-2 text-sm">Refresh</button></div>
    <p className="mt-4 rounded-xl border border-amber-300/20 bg-amber-400/[.06] p-3 text-xs leading-5 text-amber-100/80">Email and SMS providers and a background worker are not configured. Assignment records can be created, but no contractor notification is sent; pending assignments need operator follow-up.</p>
    {error && <p role="alert" className="mt-4 rounded-xl border border-red-300/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl border border-amber-300/25 bg-amber-400/10 p-3 text-sm text-amber-100">{notice}</p>}
    {loading ? <p className="mt-5 text-sm text-white/50">Loading contractors...</p> : <div className="mt-5 grid gap-3">{contractors.map((contractor) => <article key={contractor.id} className="rounded-2xl border border-white/10 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{contractor.company_name}</h3><p className="mt-1 text-sm text-white/55">{contractor.contact_person} Â· {contractor.phone} Â· {contractor.email} Â· {contractor.city}</p><p className="mt-2 text-xs text-white/45">{contractor.contractor_services.filter((x) => x.is_active).map((x) => x.service_name).join(', ') || 'No active services'} Â· ZIPs {contractor.contractor_service_areas.filter((x) => x.is_active).map((x) => x.zip_code).join(', ') || 'not configured'}</p><p className="mt-2 text-xs text-white/45">Priority {contractor.assignment_priority} Â· Capacity {contractor.lead_capacity} Â· {contractor.status} Â· assignments {contractor.assignment_status}</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => edit(contractor)} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Edit</button><button type="button" onClick={() => void toggleStatus(contractor)} className="rounded-lg border border-white/15 px-3 py-2 text-xs">{contractor.status === 'active' ? 'Deactivate' : 'Activate'}</button><button type="button" onClick={() => void toggleAssignment(contractor)} disabled={contractor.status !== 'active'} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40">{contractor.assignment_status === 'enabled' ? 'Pause' : 'Resume'}</button></div></div></article>)}</div>}
    <section className="mt-5 border-t border-white/10 pt-4"><h3 className="text-sm font-semibold">Contractor performance</h3><p className="mt-1 text-xs text-white/45">Counts use assignment history. Acceptance rate excludes offers still awaiting a response.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{contractors.map((contractor) => <div key={`performance-${contractor.id}`} className="rounded-xl border border-white/10 p-3"><p className="text-sm font-medium">{contractor.company_name}</p><p className="mt-1 text-xs text-white/50">{contractor.performance?.total ?? 0} total ? {contractor.performance?.pending ?? 0} awaiting ? {contractor.performance?.accepted ?? 0} accepted ? {contractor.performance?.completed ?? 0} completed</p><p className="mt-1 text-xs text-white/45">{contractor.performance?.rejected ?? 0} declined ? {contractor.performance?.expired ?? 0} expired{contractor.performance?.acceptance_rate_percent !== null && contractor.performance?.acceptance_rate_percent !== undefined ? ` ? ${contractor.performance.acceptance_rate_percent}% acceptance` : ''}</p></div>)}</div></section>

    <form onSubmit={save} className="mt-6 border-t border-white/10 pt-6"><h3 className="font-semibold">{editing ? 'Edit contractor' : 'Add contractor'}</h3><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><label className="text-xs text-white/55">Company name<input required maxLength={180} className={control} value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })}/></label><label className="text-xs text-white/55">Legal business name (optional)<input className={control} value={form.legal_business_name} onChange={(e) => setForm({ ...form, legal_business_name: e.target.value })}/></label><label className="text-xs text-white/55">Contact person<input required maxLength={160} className={control} value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })}/></label><label className="text-xs text-white/55">Business email<input required type="email" className={control} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></label><label className="text-xs text-white/55">Business phone<input required type="tel" className={control} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></label><label className="text-xs text-white/55">Alternate phone (optional)<input className={control} value={form.alternate_phone} onChange={(e) => setForm({ ...form, alternate_phone: e.target.value })}/></label><label className="text-xs text-white/55">Website (optional)<input className={control} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })}/></label><label className="text-xs text-white/55 sm:col-span-2">Business address (optional)<input className={control} value={form.business_address} onChange={(e) => setForm({ ...form, business_address: e.target.value })}/></label><label className="text-xs text-white/55">City<input required className={control} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}/></label><label className="text-xs text-white/55">State<input maxLength={2} className={control} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value.toUpperCase().slice(0, 2) })}/></label><label className="text-xs text-white/55">Postal code<input inputMode="numeric" maxLength={5} className={control} value={form.postal_code} onChange={(e) => setForm({ ...form, postal_code: e.target.value.replace(/\D/g, "").slice(0, 5) })}/></label><label className="text-xs text-white/55">Contractor status<select className={control} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value, assignment_status: e.target.value === 'active' ? form.assignment_status : 'paused' })}><option value="inactive">Inactive</option><option value="active">Active</option><option value="suspended">Suspended</option></select></label><label className="text-xs text-white/55">New assignments<select className={control} value={form.assignment_status} onChange={(e) => setForm({ ...form, assignment_status: e.target.value })}><option value="paused">Paused</option><option value="enabled">Enabled</option></select></label><label className="text-xs text-white/55">Assignment priority (lower first)<input type="number" min="0" max="1000" className={control} value={form.assignment_priority} onChange={(e) => setForm({ ...form, assignment_priority: e.target.value })}/></label><label className="text-xs text-white/55">Active lead capacity<input type="number" min="1" max="1000" className={control} value={form.lead_capacity} onChange={(e) => setForm({ ...form, lead_capacity: e.target.value })}/></label><label className="text-xs text-white/55">Billing period<select className={control} value={form.billing_period} onChange={(e) => setForm({ ...form, billing_period: e.target.value })}><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><label className="text-xs text-white/55">Payment due (days)<input type="number" min="1" max="90" className={control} value={form.payment_terms_days} onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}/></label><label className="flex items-center gap-2 text-xs text-white/55"><input type="checkbox" checked={form.notify_email} onChange={(e) => setForm({ ...form, notify_email: e.target.checked })}/>Email notification preference</label><label className="flex items-center gap-2 text-xs text-white/55"><input type="checkbox" checked={form.notify_sms} onChange={(e) => setForm({ ...form, notify_sms: e.target.checked })}/>SMS notification preference</label><label className="text-xs text-white/55 sm:col-span-2">Covered ZIP codes (comma or space separated)<input className={control} placeholder="77002, 77003, 77004" value={form.zip_text} onChange={(e) => setForm({ ...form, zip_text: e.target.value })}/></label></div>
      <fieldset className="mt-4"><legend className="text-xs text-white/55">Services offered</legend><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{SERVICE_OPTIONS.map(([code, label]) => <label key={code} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65"><input type="checkbox" checked={form.service_codes.includes(code)} onChange={(event) => setForm({ ...form, service_codes: event.target.checked ? [...form.service_codes, code] : form.service_codes.filter((item) => item !== code) })}/>{label}</label>)}</div></fieldset>
      <div className="mt-4 flex flex-wrap gap-2"><button disabled={saving} className="rounded-xl bg-[#ff9a21] px-5 py-3 text-sm font-semibold text-black disabled:opacity-50">{saving ? 'Savingâ€¦' : editing ? 'Save contractor' : 'Add contractor'}</button>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blank); setNotice('') }} className="rounded-xl border border-white/15 px-5 py-3 text-sm">Cancel edit</button>}</div>
    </form>
  </section>
}





