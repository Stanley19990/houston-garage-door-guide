'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export function ContractorLogin() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/contractor/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Sign-in failed.')
      router.replace('/contractor'); router.refresh()
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Sign-in failed.') }
    finally { setBusy(false) }
  }

  return <main className="min-h-screen bg-[#0a0c10] px-5 py-12 text-[#f6f5f2]"><div className="mx-auto max-w-md"><p className="kicker">Contractor access</p><h1 className="mt-3 text-3xl font-semibold">Sign in to your company dashboard</h1><p className="mt-3 text-sm leading-6 text-white/55">Use the login your company administrator provided. You will see only leads assigned to your company.</p><form onSubmit={submit} className="glass mt-7 space-y-4 rounded-2xl p-5"><label className="block text-sm text-white/65">Email<input required type="email" autoComplete="username" className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 px-4 py-3 text-white" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="block text-sm text-white/65">Password<input required type="password" autoComplete="current-password" className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 px-4 py-3 text-white" value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p role="alert" className="text-sm text-red-200">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-[#ff9a21] px-4 py-3 font-semibold text-black disabled:opacity-50">{busy ? 'Signing in...' : 'Sign in'}</button></form><p className="mt-5 text-center text-sm text-white/45"><Link href="/" className="hover:text-white">Back to Houston Garage Door Guide</Link></p></div></main>
}
