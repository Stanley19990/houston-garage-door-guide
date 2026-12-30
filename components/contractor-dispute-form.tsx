'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

export function ContractorDisputeForm({ assignmentId }: { assignmentId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [description, setDescription] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/contractor/disputes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ assignment_id: assignmentId, reason, description }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not submit dispute.')
      setNotice('Dispute submitted for operator review.'); setOpen(false); router.refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not submit dispute.') }
    finally { setBusy(false) }
  }
  return <div className="mt-3"><button type="button" onClick={() => setOpen((value) => !value)} className="text-xs text-white/50 underline">{open ? 'Close dispute form' : 'Dispute this lead'}</button>{open && <form onSubmit={submit} className="mt-2 grid gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-2"><label className="text-xs text-white/50">Reason<select required className="mt-1 w-full" value={reason} onChange={(event) => setReason(event.target.value)}><option value="">Select</option><option value="duplicate">Duplicate lead</option><option value="invalid_contact">Invalid contact details</option><option value="outside_service_area">Outside service area</option><option value="service_mismatch">Service mismatch</option><option value="other">Other</option></select></label><label className="text-xs text-white/50 sm:col-span-2">Details<textarea required minLength={10} maxLength={3000} rows={3} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-white" value={description} onChange={(event) => setDescription(event.target.value)} /></label><button disabled={busy} className="w-fit rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-50">{busy ? 'Submitting...' : 'Submit dispute'}</button></form>}{notice && <p role="status" className="mt-2 text-xs text-amber-100">{notice}</p>}</div>
}
