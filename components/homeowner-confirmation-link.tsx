'use client'

import { useState } from 'react'

export function HomeownerConfirmationLink({ leadId, state }: { leadId: string; state: string | null | undefined }) {
  const [link, setLink] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true); setNotice('')
    try {
      const response = await fetch(`/api/inbox/leads/${leadId}/confirmation`, { method: 'POST' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not create confirmation link.')
      setLink(`${window.location.origin}${result.path}`)
      setNotice('One-time link created. It expires in 30 days and has not been sent to the homeowner.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not create confirmation link.') }
    finally { setBusy(false) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setNotice('Link copied. Share it with the homeowner through your approved contact channel.') }
    catch { setNotice('Copy failed. Select and copy the link text.') }
  }
  return <div className="mt-3 rounded-xl border border-white/10 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-white/55">Homeowner completion: <span className="text-white/80">{state || 'not requested'}</span></p><button type="button" disabled={busy} onClick={() => void create()} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-50">{busy ? 'Creating...' : 'Create confirmation link'}</button></div>{link && <div className="mt-2 flex flex-wrap gap-2"><input readOnly aria-label="One-time homeowner confirmation link" className="min-w-0 flex-1 text-xs" value={link} /><button type="button" onClick={() => void copy()} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Copy link</button></div>}{notice && <p role="status" className="mt-2 text-xs text-amber-100">{notice}</p>}</div>
}
