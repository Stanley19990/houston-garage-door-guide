'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'

export function HomeownerConfirmation() {
  const [token, setToken] = useState('')
  const [service, setService] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<'confirmed' | 'disputed' | ''>('')
  const [feedback, setFeedback] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const value = window.location.hash.slice(1)
    if (!/^[0-9a-f]{64}$/i.test(value)) { setError('This confirmation link is invalid or expired.'); setLoading(false); return }
    setToken(value)
    void fetch('/api/homeowner/confirmation', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'inspect', token: value }) })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); setService(result.service) })
      .catch((issue) => setError(issue instanceof Error ? issue.message : 'Could not verify this link.'))
      .finally(() => setLoading(false))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/homeowner/confirmation', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'submit', token, outcome, feedback }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save your response.')
      window.history.replaceState(null, '', window.location.pathname)
      setToken('')
      setNotice(outcome === 'confirmed' ? 'Thank you. Your completion confirmation was recorded.' : 'Thank you. Your concern was sent to the operations team for review.')
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Could not save your response.') }
    finally { setSubmitting(false) }
  }

  return <main className="min-h-screen bg-[#0a0c10] px-5 py-12 text-[#f6f5f2]"><div className="mx-auto max-w-xl"><p className="kicker">Service follow-up</p><h1 className="mt-3 text-3xl font-semibold">Confirm your service</h1><p className="mt-3 text-sm leading-6 text-white/55">This page records whether the garage door service was completed as expected. It does not change your contractor’s invoice or charge you.</p><section className="glass mt-7 rounded-2xl p-5">{loading ? <p className="text-sm text-white/55">Checking your secure link...</p> : notice ? <p role="status" className="text-sm leading-6 text-emerald-200">{notice}</p> : error ? <p role="alert" className="text-sm leading-6 text-red-200">{error}</p> : <><p className="text-xs uppercase tracking-wider text-white/40">Service request</p><p className="mt-2 text-lg font-medium">{service}</p><form onSubmit={submit} className="mt-5 space-y-3"><label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 p-3 text-sm"><input required type="radio" name="outcome" value="confirmed" checked={outcome === 'confirmed'} onChange={() => setOutcome('confirmed')} /><span>Yes, the service was completed as expected.</span></label><label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 p-3 text-sm"><input required type="radio" name="outcome" value="disputed" checked={outcome === 'disputed'} onChange={() => setOutcome('disputed')} /><span>I need help with an issue related to this service.</span></label>{outcome === 'disputed' && <label className="block text-sm text-white/65">Tell us what still needs attention<textarea required minLength={5} maxLength={3000} rows={4} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-white" value={feedback} onChange={(event) => setFeedback(event.target.value)} /></label>}{error && <p role="alert" className="text-sm text-red-200">{error}</p>}<button disabled={submitting || !outcome} className="w-full rounded-xl bg-[#ff9a21] px-4 py-3 font-semibold text-black disabled:opacity-50">{submitting ? 'Saving...' : 'Submit response'}</button></form></>}</section><p className="mt-5 text-center text-xs text-white/40">If you need immediate assistance, contact the company that performed your service.</p><Link href="/" className="mt-4 block text-center text-xs text-white/45 hover:text-white">Return to the guide</Link></div></main>
}
