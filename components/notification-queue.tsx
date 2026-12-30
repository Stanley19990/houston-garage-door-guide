'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, RotateCw } from 'lucide-react'

type Job = {
  id: string
  lead_id: string | null
  contractor_id: string | null
  recipient: string
  channel: string
  notification_type: string
  provider: string
  status: string
  attempt_count: number
  max_attempts: number
  next_attempt_at: string | null
  last_error: string | null
  created_at: string
  contractors?: { company_name?: string } | null
}

export function NotificationQueue() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [configured, setConfigured] = useState(false)
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/inbox/notifications')
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not load notifications.')
      setJobs(result.jobs ?? [])
      setConfigured(Boolean(result.provider?.configured))
      setReason(result.provider?.reason ?? '')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load notifications.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function retry(id: string) {
    setBusy(id)
    setNotice('')
    try {
      const response = await fetch(`/api/inbox/notifications/${id}/retry`, { method: 'POST' })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not requeue notification.')
      setNotice(result.message || 'Notification requeued.')
      await refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not requeue notification.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="glass mt-6 rounded-2xl p-5" aria-labelledby="notification-queue-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="notification-queue-title" className="text-lg font-semibold">Contractor notifications</h2>
          <p className="mt-1 text-xs text-white/50">Queue history for assignment email and SMS notices.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70 disabled:opacity-50">
          <RefreshCw size={14} aria-hidden="true" /> Refresh queue
        </button>
      </div>
      {!configured && <p className="mt-4 rounded-xl border border-amber-300/25 bg-amber-300/[.06] p-3 text-sm leading-6 text-amber-100">No delivery provider is configured. Jobs stay queued and no email or text is sent. {reason}</p>}
      {notice && <p role="status" className="mt-3 text-sm text-amber-200">{notice}</p>}
      {loading ? <p className="mt-4 text-sm text-white/45">Loading queue…</p> : jobs.length === 0 ? <p className="mt-4 text-sm text-white/45">No notification jobs yet.</p> : (
        <div className="mt-4 space-y-2">
          {jobs.map((job) => (
            <article key={job.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{job.notification_type.replaceAll('_', ' ')} · {job.channel.toUpperCase()}</p>
                  <p className="mt-1 text-xs text-white/55">{job.contractors?.company_name || 'Contractor'} · {job.recipient} · {job.status.replaceAll('_', ' ')} · attempts {job.attempt_count}/{job.max_attempts}</p>
                  {job.last_error && <p className="mt-1 text-xs text-red-200">{job.last_error}</p>}
                </div>
                {job.status !== 'sent' && job.attempt_count < job.max_attempts && <button type="button" disabled={busy === job.id} onClick={() => void retry(job.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-white/70 disabled:opacity-50"><RotateCw size={13} aria-hidden="true" /> Requeue</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
