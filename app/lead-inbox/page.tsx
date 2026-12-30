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
  let hasExtendedSchema = true

  try {
    const { data, error } = await supabaseAdmin()
      .from('leads')
      .select('id, created_at, name, phone, email, zip, city, service_address, job_type, urgency, message, issue_answers, additional_instructions, preferred_date, preferred_window, appointment_status, sharing_consent_at, homeowner_completion_status, qualification_status, qualification_reason, duplicate_of, lead_assignments(id, contractor_id, assignment_sequence, status, agreed_price_cents, agreed_currency, billing_trigger, expires_at, contractors(company_name)), image_paths, source_path, status, notes')
      .order('created_at', { ascending: false })
      .limit(500)

    let rows: unknown = data
    if (error) {
      hasExtendedSchema = false
      const fallback = await supabaseAdmin().from('leads')
        .select('id, created_at, name, phone, email, zip, city, service_address, job_type, urgency, message, issue_answers, additional_instructions, preferred_date, preferred_window, appointment_status, image_paths, source_path, status, notes')
        .order('created_at', { ascending: false }).limit(500)
      if (fallback.error) loadError = fallback.error.message
      else {
        rows = fallback.data
        loadError = 'Multi-contractor migration is not applied. Existing leads are shown; assignment, pricing, and activity controls need the migration.'
      }
    }
    if (rows) {
      leads = rows as Lead[]
      if (hasExtendedSchema && leads.length) {
        const { data: activities, error: activityError } = await supabaseAdmin()
          .from('lead_activity')
          .select('id, lead_id, activity_type, description, created_at')
          .in('lead_id', leads.map((lead) => lead.id))
          .order('created_at', { ascending: false })
          .limit(2000)
        if (activityError) loadError = 'Lead activity history could not be loaded.'
        else {
          const byLead = new Map<string, NonNullable<Lead['activity']>>()
          for (const activity of activities ?? []) {
            const list = byLead.get(activity.lead_id) ?? []
            list.push(activity)
            byLead.set(activity.lead_id, list)
          }
          for (const lead of leads) lead.activity = byLead.get(lead.id) ?? []
        }
      }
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
