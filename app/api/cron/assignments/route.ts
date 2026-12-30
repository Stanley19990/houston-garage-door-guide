import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

function authorized(request: Request, expected: string) {
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const a = Buffer.from(supplied)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  const secret = process.env.ASSIGNMENT_CRON_SECRET
  if (!secret) return NextResponse.json({ ok: false, error: 'Assignment scheduler is not configured.' }, { status: 503 })
  if (!authorized(request, secret)) return NextResponse.json({ ok: false, error: 'Unauthorized.' }, { status: 401 })
  const admin = supabaseAdmin()
  const { data, error } = await admin.rpc('expire_and_reassign_leads', { p_batch_size: 100 })
  if (error) {
    console.error('assignment expiry job failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Assignment expiry job failed.' }, { status: 503 })
  }
  const { data: overdueInvoices, error: overdueError } = await admin.rpc('mark_overdue_contractor_invoices')
  if (overdueError) {
    console.error('invoice overdue sweep failed:', overdueError.message)
    return NextResponse.json({ ok: false, assignment_results: data, error: 'Invoice overdue sweep failed.' }, { status: 503 })
  }
  return NextResponse.json({ ok: true, ...data, invoices_marked_overdue: overdueInvoices })
}
