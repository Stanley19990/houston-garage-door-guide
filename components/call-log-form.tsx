'use client'

import { useState } from 'react'

const RESULTS = ['answered', 'voicemail', 'no_answer', 'wrong_number', 'callback_requested', 'accepted', 'rejected', 'other']

export function CallLogForm({ leadId, assignmentId, onSaved }: { leadId: string; assignmentId?: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState('no_answer')
  const [person, setPerson] = useState('')
  const [leadReceived, setLeadReceived] = useState('')
  const [accepts, setAccepts] = useState('')
  const [willContact, setWillContact] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [notes, setNotes] = useState('')
  const field = 'mt-1 w-full rounded-lg border border-white/15 bg-[#101318] px-3 py-2 text-sm text-white'
  const booleanFields = [
    { label: 'Lead received', value: leadReceived, set: setLeadReceived },
    { label: 'Contractor accepts', value: accepts, set: setAccepts },
    { label: 'Will contact homeowner', value: willContact, set: setWillContact },
  ]
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    const bool = (value: string) => value === '' ? null : value === 'yes'
    try {
      const response = await fetch('/api/inbox/calls', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        lead_id: leadId, assignment_id: assignmentId ?? null, call_result: result, person_contacted: person,
        lead_received: bool(leadReceived), contractor_accepts: bool(accepts), will_contact_homeowner: bool(willContact),
        follow_up_at: followUp ? new Date(followUp).toISOString() : null, notes,
      }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save call details.')
      setNotice('Call result recorded.'); setNotes(''); setOpen(false); onSaved()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save call details.') }
    finally { setBusy(false) }
  }
  return <div className="mt-3"><button type="button" className="text-xs text-amber-200 underline" onClick={() => setOpen(!open)}>{open ? 'Close call log' : 'Log contractor call'}</button>{notice && <p role="status" className="mt-2 text-xs text-emerald-200">{notice}</p>}{error && <p role="alert" className="mt-2 text-xs text-red-200">{error}</p>}{open && <form onSubmit={save} className="mt-3 grid gap-3 rounded-xl border border-white/10 bg-black/10 p-3 sm:grid-cols-2"><label className="text-xs text-white/55">Call result<select className={field} value={result} onChange={(e) => setResult(e.target.value)}>{RESULTS.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label><label className="text-xs text-white/55">Person contacted<input className={field} value={person} onChange={(e) => setPerson(e.target.value)} maxLength={160}/></label>{booleanFields.map(({ label, value, set }) => <label key={label} className="text-xs text-white/55">{label}<select className={field} value={value} onChange={(e) => set(e.target.value)}><option value="">Not recorded</option><option value="yes">Yes</option><option value="no">No</option></select></label>)}<label className="text-xs text-white/55">Next follow-up (optional)<input className={field} type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)}/></label><label className="text-xs text-white/55 sm:col-span-2">Private call notes<textarea className={`${field} min-h-20`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000}/></label><button disabled={busy} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-50 sm:col-span-2">{busy ? 'Saving…' : 'Save call result'}</button></form>}</div>
}
