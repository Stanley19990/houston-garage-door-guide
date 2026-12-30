import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isInboxAuthed())) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ ok: false, error: 'Invalid contractor.' }, { status: 400 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
  const serviceCodes = Array.isArray(body.service_codes) ? [...new Set(body.service_codes.filter((value: unknown): value is string => typeof value === 'string'))] : null
  const zipCodes = Array.isArray(body.zip_codes) ? [...new Set(body.zip_codes.filter((value: unknown): value is string => typeof value === 'string').map((value: string) => value.trim()))] : null
  if (!serviceCodes || !zipCodes) return NextResponse.json({ ok: false, error: 'Provide service_codes and zip_codes arrays.' }, { status: 400 })
  const { error } = await supabaseAdmin().rpc('replace_contractor_coverage', {
    p_contractor_id: id,
    p_service_codes: serviceCodes,
    p_zip_codes: zipCodes,
  })
  if (error) {
    console.error('contractor coverage update failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Could not update services or ZIP coverage.' }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
