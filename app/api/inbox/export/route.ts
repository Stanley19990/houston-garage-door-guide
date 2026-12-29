import { NextResponse } from 'next/server'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'

function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value)
  // Keep spreadsheet apps from evaluating submitted text as a formula.
  if (/^[\s]*[=+@-]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET() {
  if (!(await isInboxAuthed())) {
    return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 })
  }

  const { data, error } = await supabaseAdmin()
    .from('leads')
    .select('created_at, name, phone, email, zip, city, service_address, job_type, urgency, status, appointment_status, preferred_date, preferred_window, source_path, message, issue_answers, additional_instructions, notes')
    .order('created_at', { ascending: false })
    .limit(5000)

  if (error) {
    console.error('lead export failed:', error.message)
    return NextResponse.json({ ok: false, error: 'Export failed.' }, { status: 500 })
  }

  const columns = ['created_at', 'name', 'phone', 'email', 'zip', 'city', 'service_address', 'job_type', 'urgency', 'status', 'appointment_status', 'preferred_date', 'preferred_window', 'source_path', 'message', 'issue_answers', 'additional_instructions', 'notes']
  const rows = [
    columns.join(','),
    ...(data ?? []).map((row) => columns.map((column) => { const value = (row as Record<string, unknown>)[column]; return csvCell(typeof value === 'object' && value !== null ? JSON.stringify(value) : value) }).join(',')),
  ]

  return new NextResponse(rows.join('\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="houston-garage-door-leads.csv"',
      'cache-control': 'no-store',
    },
  })
}
