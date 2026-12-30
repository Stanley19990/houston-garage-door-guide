'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, LockKeyhole } from 'lucide-react'

export function InboxLogin() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!password) return setError('Enter your password.')
    setSending(true)
    try {
      const res = await fetch('/api/inbox/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        setError(json.error || 'Sign in failed.')
        setSending(false)
        return
      }
      router.replace('/lead-inbox')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
      setSending(false)
    }
  }

  return (
    <main className="site-noise grid min-h-screen place-items-center bg-[#0a0c10] px-5 text-[#f6f5f2]">
      <div className="w-full max-w-md">
        <div className="glass rounded-3xl p-7 md:p-9">
          <span className="grid size-12 place-items-center rounded-2xl bg-amber-400 text-black">
            <LockKeyhole size={20} aria-hidden="true" />
          </span>
          <p className="kicker mt-6">Private area</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Lead inbox</h1>
          <p className="mt-3 text-sm leading-6 text-white/55">
            Sign in with your individual administrator account. The shared inbox password remains available for recovery.
          </p>

          <form onSubmit={submit} className="mt-6">
            <label className="text-sm text-white/65" htmlFor="inbox-email">Administrator email</label>
            <input id="inbox-email" type="email" autoComplete="username" className="mt-2" placeholder="admin@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <label className="mt-4 block text-sm text-white/65" htmlFor="inbox-password">{email ? 'Account password' : 'Shared recovery password'}</label>
            <input
              id="inbox-password"
              type="password"
              autoComplete="current-password"
              className="mt-2"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && (
              <p className="mt-3 text-sm text-amber-300" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={sending}
              className="mt-5 w-full rounded-xl bg-[#ff9a21] px-5 py-3 font-semibold text-black transition hover:bg-[#ffb347] disabled:opacity-60"
            >
              {sending ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>

        <Link href="/" className="mt-6 inline-flex items-center gap-2 text-sm text-white/45 transition hover:text-white">
          <ArrowLeft size={15} aria-hidden="true" /> Back to the guide
        </Link>
      </div>
    </main>
  )
}
