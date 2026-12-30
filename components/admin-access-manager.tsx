'use client'

import { useEffect, useState, type FormEvent } from 'react'

type AdminUser = { id: string; email: string; role: string; status: 'active' | 'disabled' }

export function AdminAccessManager() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('operations')
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null)
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function refresh() {
    const response = await fetch('/api/inbox/users')
    const data = await response.json()
    if (response.ok && data.ok) setUsers(data.users)
    else if (response.status !== 503) setNotice(data.error || 'Could not load admin accounts.')
  }
  useEffect(() => { void refresh() }, [])
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice(''); setCredentials(null)
    try {
      const response = await fetch('/api/inbox/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, role }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not create admin login.')
      setCredentials({ email: data.email, password: data.temporary_password }); setEmail('')
      setNotice('Account created. Share the temporary credentials privately and have the administrator change the password after sign-in.')
      await refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not create admin login.') }
    finally { setBusy(false) }
  }
  async function toggle(user: AdminUser) {
    setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/inbox/users', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user_id: user.id, status: user.status === 'active' ? 'disabled' : 'active' }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not update admin account.')
      await refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not update admin account.') }
    finally { setBusy(false) }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const response = await fetch('/api/inbox/password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not update password.')
      setPassword(''); setNotice('Password changed.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not update password.') }
    finally { setBusy(false) }
  }
  return <section className="glass mt-6 rounded-2xl p-5"><h2 className="text-lg font-semibold">Administrator accounts</h2><p className="mt-1 text-xs leading-5 text-white/50">Individual Supabase Auth logins. All active roles currently have full inbox operations access. The shared recovery password remains enabled.</p>{users.length > 0 && <div className="mt-4 space-y-2">{users.map((user) => <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2"><p className="text-sm">{user.email}<span className="ml-2 text-xs text-white/45">{user.role} · {user.status}</span></p><button type="button" disabled={busy} onClick={() => void toggle(user)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs">{user.status === 'active' ? 'Disable login' : 'Enable login'}</button></div>)}</div>}<form onSubmit={create} className="mt-4 flex flex-wrap items-end gap-2 border-t border-white/10 pt-4"><label className="min-w-52 flex-1 text-xs text-white/50">Admin email<input required type="email" className="mt-1 w-full" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="text-xs text-white/50">Role<select className="mt-1" value={role} onChange={(event) => setRole(event.target.value)}><option value="operations">Operations</option><option value="admin">Admin</option><option value="owner">Owner</option></select></label><button disabled={busy} className="rounded-xl bg-[#ff9a21] px-4 py-3 text-sm font-semibold text-black disabled:opacity-50">Create admin login</button></form>{credentials && <div className="mt-3 rounded-xl border border-amber-300/25 bg-amber-400/[.06] p-3 text-sm"><p className="font-medium text-amber-100">One-time temporary password</p><p className="mt-2 break-all text-white/75">{credentials.email}<br/><span className="select-all font-mono">{credentials.password}</span></p></div>}<details className="mt-4 border-t border-white/10 pt-4"><summary className="cursor-pointer text-sm text-white/65">Change my individual account password</summary><form onSubmit={changePassword} className="mt-3 flex flex-wrap items-end gap-2"><label className="min-w-56 flex-1 text-xs text-white/50">New password (12+ characters)<input required minLength={12} maxLength={128} autoComplete="new-password" type="password" className="mt-1 w-full" value={password} onChange={(event) => setPassword(event.target.value)} /></label><button disabled={busy} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Update password</button></form></details>{notice && <p role="status" className="mt-3 text-sm text-amber-100">{notice}</p>}</section>
}
