import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  const admin = supabaseAdmin()
  const { data, error } = await admin.from('contractor_users').select('id, auth_user_id, role, status, created_at').eq('contractor_id', id).order('created_at')
  if (error) return NextResponse.json({ ok: false, error: 'Contractor account management requires the multi-contractor migration.' }, { status: 503 })
  const users = await Promise.all((data ?? []).map(async (membership) => {
    const { data: result } = await admin.auth.admin.getUserById(membership.auth_user_id)
    return { ...membership, email: result.user?.email ?? 'Email unavailable' }
  }))
  return NextResponse.json({ ok: true, users })
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = body?.role === 'owner' || body?.role === 'manager' ? body.role : 'staff'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, error: 'Enter a valid login email.' }, { status: 400 })
  const admin = supabaseAdmin()
  const { data: contractor, error: contractorError } = await admin.from('contractors').select('id').eq('id', id).maybeSingle()
  if (contractorError || !contractor) return NextResponse.json({ ok: false, error: 'Contractor not found or migration unavailable.' }, { status: contractorError ? 503 : 404 })
  const temporaryPassword = `${randomBytes(24).toString('base64url')}aA7!`
  const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password: temporaryPassword, email_confirm: true })
  if (createError || !created.user) {
    console.error('contractor auth user creation failed:', createError?.message)
    return NextResponse.json({ ok: false, error: 'Could not create login. The email may already have an auth account; use a unique email or link existing accounts in Supabase.' }, { status: 409 })
  }
  const { error: membershipError } = await admin.from('contractor_users').insert({ contractor_id: id, auth_user_id: created.user.id, role, status: 'active' })
  if (membershipError) {
    await admin.auth.admin.deleteUser(created.user.id)
    console.error('contractor membership creation failed:', membershipError.message)
    return NextResponse.json({ ok: false, error: 'Could not link this login to the contractor company.' }, { status: 500 })
  }
  await admin.from('contractor_activity').insert({ contractor_id: id, activity_type: 'portal_user_created', description: 'Administrator created a contractor portal login.', new_value: { email, role } })
  return NextResponse.json({ ok: true, email, role, temporary_password: temporaryPassword }, { status: 201 })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const userId = typeof body?.user_id === 'string' ? body.user_id : ''
  const status = body?.status === 'active' || body?.status === 'disabled' ? body.status : ''
  if (!userId || !status) return NextResponse.json({ ok: false, error: 'Invalid account update.' }, { status: 400 })
  const admin = supabaseAdmin()
  const { error } = await admin.from('contractor_users').update({ status }).eq('id', userId).eq('contractor_id', id)
  if (error) return NextResponse.json({ ok: false, error: 'Could not update account access.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
