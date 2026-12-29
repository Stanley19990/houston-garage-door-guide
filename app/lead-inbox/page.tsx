import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LeadInboxShell } from '@/components/lead-inbox-shell'
import { isInboxAuthed } from '@/lib/inbox-auth'
import { supabaseAdmin } from '@/lib/supabase-admin'
import type { Lead } from '@/lib/leads'

export const metadata: Metadata = {
  title: 'Lead Inbox',
  description: 'Private lead inbox for the Houston Garage Door Guide.',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function LeadInboxPage() {
  if (!(await isInboxAuthed())) redirect('/lead-inbox/login')

  let leads: Lead[] = []
  let loadError: string | null = null

  try {
    const { data, error } = await supabaseAdmin()
      .from('leads')
      .select('id, created_at, name, phone, email, zip, city, service_address, job_type, urgency, message, issue_answers, additional_instructions, preferred_date, preferred_window, appointment_status, image_paths, source_path, status, notes')
      .order('created_at', { ascending: false })
      .limit(500)

    if (error) loadError = error.message
    else {
      leads = (data ?? []) as Lead[]
      for (const lead of leads) {
        const paths = lead.image_paths ?? []
        if (!paths.length) continue
        const { data: signed } = await supabaseAdmin().storage.from('lead-photos').createSignedUrls(paths, 3600)
        lead.photo_urls = (signed ?? []).flatMap((item) => item.signedUrl ? [item.signedUrl] : [])
      }
    }
  } catch (error) {
    loadError = error instanceof Error ? error.message : 'Could not load leads.'
  }

  return <LeadInboxShell initialLeads={leads} loadError={loadError} />
}
