import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getNotificationProvider, notificationProviderStatus } from '@/lib/notification-provider'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

function authorized(request: Request, expected: string) {
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const a = Buffer.from(supplied)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  const secret = process.env.NOTIFICATION_CRON_SECRET
  if (!secret) return NextResponse.json({ ok: false, error: 'Notification worker is not configured.' }, { status: 503 })
  if (!authorized(request, secret)) return NextResponse.json({ ok: false, error: 'Unauthorized.' }, { status: 401 })
  const provider = getNotificationProvider()
  if (!provider) return NextResponse.json({ ok: false, processed: 0, provider: notificationProviderStatus(), error: 'Queue left unchanged; no notification was sent.' }, { status: 503 })
  const admin = supabaseAdmin()
  const { data: jobs, error } = await admin.rpc('claim_lead_email_jobs', { p_worker: 'notification-cron', p_limit: 20 })
  if (error) {
    console.error('lead email queue claim failed:', error.message)
    return NextResponse.json({ ok: false, processed: 0, error: 'Could not claim email jobs.' }, { status: 503 })
  }
  let sent = 0
  let failed = 0
  for (const job of jobs ?? []) {
    try {
      const { data: lead, error: leadError } = await admin.from('leads').select('id,name,phone,email,zip,city,service_address,job_type,urgency,message,issue_answers,additional_instructions,preferred_date,preferred_window,source_path,created_at,image_paths').eq('id', job.lead_id).single()
      if (leadError || !lead) throw new Error('Lead details could not be loaded.')
      const photoAttachments: { filename: string; content: string; contentType: string }[] = []
      for (const [index, path] of ((lead.image_paths ?? []) as string[]).entries()) {
        const { data, error: photoError } = await admin.storage.from('lead-photos').download(path)
        if (photoError || !data) throw new Error('A customer photo could not be loaded for this email.')
        const extension = path.split('.').pop()?.toLowerCase() || 'jpg'
        const contentType = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg'
        photoAttachments.push({ filename: `customer-photo-${index + 1}.${extension}`, content: Buffer.from(await data.arrayBuffer()).toString('base64'), contentType })
      }
      const isForward = job.email_type === 'manual_forward'
      const details = [
        `Request reference: HGD-${lead.id.slice(0, 8).toUpperCase()}`,
        `Service: ${lead.job_type}`,
        `Urgency: ${lead.urgency}`,
        `Location: ${lead.service_address || ''}, ${lead.city || 'Houston'}, TX ${lead.zip}`,
        `Preferred appointment (pending confirmation): ${lead.preferred_date || 'No date'} / ${lead.preferred_window || 'No time window'}`,
        `Customer: ${lead.name}`,
        `Phone: ${lead.phone}`,
        `Email: ${lead.email || 'Not provided'}`,
        `Problem: ${lead.message || 'No written description provided.'}`,
        `Answers: ${JSON.stringify(lead.issue_answers || {})}`,
        `Additional instructions: ${lead.additional_instructions || 'None'}`,
        `Customer photos: ${photoAttachments.length ? `${photoAttachments.length} image(s) attached.` : 'None'}`,
        `Submitted: ${lead.created_at}`,
        `Source page: ${lead.source_path || 'Not recorded'}`,
      ]
      const result = await provider.send('email', {
        to: job.recipient_email,
        subject: `${isForward ? 'Service request forwarded' : 'New service request'}: ${lead.job_type} · ZIP ${lead.zip}`,
        text: details.join('\n'),
        idempotencyKey: job.idempotency_key,
        attachments: photoAttachments,
      })
      const { error: completeError } = await admin.rpc('complete_lead_email_job', { p_job_id: job.id, p_provider_message_id: result.providerMessageId ?? null })
      if (completeError) throw new Error('Email sent but queue state could not be finalized; provider idempotency protects retry.')
      sent += 1
    } catch (jobError) {
      failed += 1
      const message = jobError instanceof Error ? jobError.message : 'Email delivery failed.'
      console.error('lead email delivery failed:', job.id, message)
      await admin.rpc('fail_lead_email_job', { p_job_id: job.id, p_error: message }).then(({ error: failError }) => {
        if (failError) console.error('lead email retry state update failed:', failError.message)
      })
    }
  }
  return NextResponse.json({ ok: true, claimed: (jobs ?? []).length, sent, failed, provider: notificationProviderStatus() })
}
