import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function GET() {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const admin = supabaseAdmin()
  const { data, error } = await admin.from('admin_users').select('id, auth_user_id, email, role, status, created_at').order('created_at')
  if (error) return NextResponse.json({ ok: false, error: 'Individual admin accounts require the multi-contractor migration.' }, { status: 503 })
  return NextResponse.json({ ok: true, users: data ?? [] })
}

export async function POST(request: Request) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = body?.role === 'owner' || body?.role === 'admin' ? body.role : 'operations'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, error: 'Enter a valid administrator email.' }, { status: 400 })
  const admin = supabaseAdmin()
  const password = `${randomBytes(24).toString('base64url')}Q8!`
  const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (createError || !created.user) {
    console.error('admin auth user creation failed:', createError?.message)
    return NextResponse.json({ ok: false, error: 'Could not create login. The email may already have an auth account.' }, { status: 409 })
  }
  const { error } = await admin.from('admin_users').insert({ auth_user_id: created.user.id, email, role, status: 'active' })
  if (error) {
    await admin.auth.admin.deleteUser(created.user.id)
    console.error('admin membership creation failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not save admin access.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, email, role, temporary_password: password }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const id = typeof body?.user_id === 'string' ? body.user_id : ''
  const status = body?.status === 'active' || body?.status === 'disabled' ? body.status : ''
  if (!id || !status) return NextResponse.json({ ok: false, error: 'Invalid admin access update.' }, { status: 400 })
  const { error } = await supabaseAdmin().from('admin_users').update({ status }).eq('id', id)
  if (error) return NextResponse.json({ ok: false, error: 'Could not update admin access.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
