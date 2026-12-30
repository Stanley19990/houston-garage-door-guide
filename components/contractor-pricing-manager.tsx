'use client'

import { useCallback, useEffect, useState } from 'react'

const SERVICE_NAMES: Record<string, string> = {
  garage_door_repair: 'Garage Door Repair', garage_door_installation: 'Garage Door Installation',
  garage_door_replacement: 'Garage Door Replacement', opener_repair: 'Opener Repair',
  opener_installation: 'Opener Installation', opener_motor_replacement: 'Opener Motor Replacement',
  spring_repair: 'Broken Spring Repair', cable_repair: 'Cable Repair',
  track_roller_repair: 'Track and Roller Repair', maintenance: 'Maintenance',
  commercial_service: 'Commercial Service', other: 'Other',
}
type Contractor = { id: string; company_name: string; contractor_services: { service_code: string; is_active: boolean }[] }
type Price = { id: string; contractor_id: string; service_code: string; price_cents: number; currency: string; billing_trigger: string; is_active: boolean; effective_from: string; effective_until: string | null; contractors: { company_name: string }[] | null }

export function ContractorPricingManager() {
  const [contractors, setContractors] = useState<Contractor[]>([])
  const [prices, setPrices] = useState<Price[]>([])
  const [contractorId, setContractorId] = useState('')
  const [serviceCode, setServiceCode] = useState('')
  const [price, setPrice] = useState('')
  const [trigger, setTrigger] = useState('accepted_qualified_lead')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const refresh = useCallback(async () => {
    try {
      const [contractorResponse, priceResponse] = await Promise.all([fetch('/api/inbox/contractors', { cache: 'no-store' }), fetch('/api/inbox/pricing', { cache: 'no-store' })])
      const [contractorData, priceData] = await Promise.all([contractorResponse.json().catch(() => ({})), priceResponse.json().catch(() => ({}))])
      if (!contractorResponse.ok || !contractorData.ok) throw new Error(contractorData.error || 'Could not load contractors.')
      if (!priceResponse.ok || !priceData.ok) throw new Error(priceData.error || 'Could not load pricing.')
      setContractors(contractorData.contractors ?? []); setPrices(priceData.pricing ?? [])
      setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load pricing.') }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const selected = contractors.find((contractor) => contractor.id === contractorId)
  const serviceOptions = selected?.contractor_services.filter((service) => service.is_active) ?? []
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/inbox/pricing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contractor_id: contractorId, service_code: serviceCode, price, billing_trigger: trigger }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not save pricing.')
      setNotice('Agreed price saved. Previous pricing remains in history.'); setPrice(''); await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save pricing.') }
    finally { setBusy(false) }
  }
  const field = 'mt-1 w-full rounded-xl border border-white/15 bg-[#101318] px-3 py-2.5 text-sm text-white'
  return <section className="glass mt-6 rounded-3xl p-5 sm:p-7" aria-labelledby="contractor-pricing-heading">
    <p className="kicker">Agreed rates</p><h2 id="contractor-pricing-heading" className="mt-2 text-2xl font-semibold">Contractor pricing</h2><p className="mt-2 text-sm leading-6 text-white/50">Only enter rates agreed with the contractor. Prices are stored as integer cents and changes preserve prior effective rates.</p>
    {error && <p role="alert" className="mt-4 rounded-xl border border-red-300/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}{notice && <p role="status" className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-400/[.06] p-3 text-sm text-emerald-100">{notice}</p>}
    <form onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs text-white/55">Contractor<select required className={field} value={contractorId} onChange={(event) => { setContractorId(event.target.value); setServiceCode('') }}><option value="">Select</option>{contractors.map((contractor) => <option key={contractor.id} value={contractor.id}>{contractor.company_name}</option>)}</select></label><label className="text-xs text-white/55">Service<select required className={field} value={serviceCode} onChange={(event) => setServiceCode(event.target.value)}><option value="">Select</option>{serviceOptions.map((service) => <option key={service.service_code} value={service.service_code}>{SERVICE_NAMES[service.service_code] || service.service_code}</option>)}</select></label><label className="text-xs text-white/55">Agreed lead price (USD)<input required inputMode="decimal" placeholder="0.00" className={field} value={price} onChange={(event) => setPrice(event.target.value)}/></label><label className="text-xs text-white/55">Billing trigger<select className={field} value={trigger} onChange={(event) => setTrigger(event.target.value)}><option value="accepted_qualified_lead">Accepted qualified lead</option><option value="qualified_lead_delivered">Qualified lead delivered</option></select></label><button disabled={busy || !contractorId || !serviceCode} className="rounded-xl bg-[#ff9a21] px-5 py-3 text-sm font-semibold text-black disabled:opacity-50 sm:col-span-2 lg:col-span-4">{busy ? 'Saving…' : 'Save agreed rate'}</button></form>
    <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs uppercase tracking-wide text-white/40"><tr><th className="pb-3 pr-3">Contractor</th><th className="pb-3 pr-3">Service</th><th className="pb-3 pr-3">Price</th><th className="pb-3 pr-3">Billing trigger</th><th className="pb-3">Effective</th></tr></thead><tbody>{prices.map((item) => <tr key={item.id} className="border-t border-white/10"><td className="py-3 pr-3">{item.contractors?.[0]?.company_name || 'Contractor'}</td><td className="py-3 pr-3">{SERVICE_NAMES[item.service_code] || item.service_code}</td><td className="py-3 pr-3">${(item.price_cents / 100).toFixed(2)} {item.currency}</td><td className="py-3 pr-3">{item.billing_trigger.replaceAll('_', ' ')}</td><td className="py-3">{item.is_active ? 'Current' : `Ended ${item.effective_until ? new Date(item.effective_until).toLocaleDateString() : ''}`}</td></tr>)}</tbody></table>{!prices.length && <p className="mt-2 text-sm text-white/40">No contractor rates entered.</p>}</div>
  </section>
}
