'use client'

import { useEffect, useState, type FormEvent } from 'react'

type Company = { id: string; company_name: string }
type Member = { id: string; auth_user_id: string; email: string; role: string; status: 'active' | 'disabled' }

export function ContractorAccessManager() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [companyId, setCompanyId] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('staff')
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function loadCompanies() {
    const response = await fetch('/api/inbox/contractors')
    const data = await response.json()
    if (response.ok && data.ok) setCompanies(data.contractors.map((item: Company) => ({ id: item.id, company_name: item.company_name })))
  }
  async function loadMembers(id: string) {
    setBusy(true); setNotice('')
    try {
      const response = await fetch(`/api/inbox/contractors/${id}/users`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load access accounts.')
      setMembers(data.users)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not load access accounts.') }
    finally { setBusy(false) }
  }
  useEffect(() => { void loadCompanies() }, [])
  useEffect(() => { if (companyId) void loadMembers(companyId); else setMembers([]) }, [companyId])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice(''); setCredentials(null)
    try {
      const response = await fetch(`/api/inbox/contractors/${companyId}/users`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, role }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not create login.')
      setCredentials({ email: data.email, password: data.temporary_password })
      setEmail(''); setNotice('Account created. Copy these credentials now and share them with the contractor through a secure channel.')
      await loadMembers(companyId)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not create login.') }
    finally { setBusy(false) }
  }

  async function setStatus(member: Member) {
    const status = member.status === 'active' ? 'disabled' : 'active'
    setBusy(true); setNotice('')
    try {
      const response = await fetch(`/api/inbox/contractors/${companyId}/users`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user_id: member.id, status }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not update account.')
      await loadMembers(companyId)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not update account.') }
    finally { setBusy(false) }
  }

  return <section className="glass mt-6 rounded-2xl p-5"><h2 className="text-lg font-semibold">Contractor portal access</h2><p className="mt-1 text-xs leading-5 text-white/50">Create company-specific logins and disable access here. Temporary passwords are shown once and are not emailed.</p><label className="mt-4 block max-w-xl text-xs text-white/50">Company<select className="mt-1 w-full" value={companyId} onChange={(event) => { setCredentials(null); setCompanyId(event.target.value) }}><option value="">Select a company</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.company_name}</option>)}</select></label>
    {companyId && <><div className="mt-4 space-y-2">{members.length === 0 ? <p className="text-sm text-white/45">No portal accounts yet.</p> : members.map((member) => <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2"><p className="text-sm">{member.email}<span className="ml-2 text-xs text-white/45">{member.role} · {member.status}</span></p><button type="button" disabled={busy} onClick={() => void setStatus(member)} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs">{member.status === 'active' ? 'Disable login' : 'Enable login'}</button></div>)}</div>
      <form onSubmit={create} className="mt-4 flex flex-wrap items-end gap-2 border-t border-white/10 pt-4"><label className="min-w-52 flex-1 text-xs text-white/50">Login email<input required type="email" className="mt-1 w-full" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="text-xs text-white/50">Role<select className="mt-1" value={role} onChange={(event) => setRole(event.target.value)}><option value="staff">Staff</option><option value="manager">Manager</option><option value="owner">Owner</option></select></label><button disabled={busy} className="rounded-xl bg-[#ff9a21] px-4 py-3 text-sm font-semibold text-black disabled:opacity-50">Create login</button></form>
      {credentials && <div className="mt-3 rounded-xl border border-amber-300/25 bg-amber-400/[.06] p-3 text-sm"><p className="font-medium text-amber-100">One-time temporary password</p><p className="mt-2 break-all text-white/75">Email: {credentials.email}<br/>Password: <span className="select-all font-mono">{credentials.password}</span></p><p className="mt-2 text-xs text-white/50">Share securely. Contractor sign-in expires after one hour; the contractor should change the password after first sign-in.</p></div>}</>}
    {notice && <p role="status" className="mt-3 text-sm text-amber-100">{notice}</p>}</section>
}
