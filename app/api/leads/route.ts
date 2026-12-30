import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const URGENCIES = ['Emergency', 'As soon as possible', 'Within this week', 'Flexible scheduling', 'This week', 'Next month', 'Just researching'] as const
const WINDOWS = ['Morning (8 AM–12 PM)', 'Afternoon (12–4 PM)', 'Late afternoon (4–7 PM)', 'No preference'] as const
const CITIES = ['Houston', 'Katy', 'Sugar Land', 'Pearland', 'Cypress', 'The Woodlands', 'Pasadena', 'Spring', 'Humble', 'Friendswood', 'Tomball', 'Richmond', 'Missouri City'] as const
const SERVICES = ['Garage Door Repair', 'Garage Door Installation', 'Garage Door Replacement', 'Garage Door Opener Repair', 'Garage Door Opener Installation', 'Garage Door Opener Motor Replacement', 'Broken Spring Repair', 'Cable Repair', 'Track and Roller Repair', 'Garage Door Maintenance', 'Commercial Garage Door Service', 'Other'] as const
const BUCKET = 'lead-photos'
const MAX_PHOTOS = 3
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const MAX_TOTAL_PHOTO_BYTES = 12 * 1024 * 1024

// Lightweight in-memory rate limit (per server instance): 5 submissions / 10 minutes / IP.
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5
const hits = new Map<string, { count: number; reset: number }>()

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS })
    if (hits.size > 5000) for (const [key, value] of hits) if (value.reset < now) hits.delete(key)
    return false
  }
  entry.count += 1
  return entry.count > MAX_PER_WINDOW
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status })
}

function field(body: Record<string, unknown> | FormData, key: string): string {
  const value = body instanceof FormData ? body.get(key) : body[key]
  return typeof value === 'string' ? value.trim() : ''
}

function cleanAnswers(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw).slice(0, 12).flatMap(([key, value]) =>
    typeof value === 'string' ? [[key.slice(0, 80), value.trim().slice(0, 300)]] : [],
  ))
}

function houstonToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (isRateLimited(ip)) return bad('Too many requests. Please wait a few minutes and try again.', 429)

    const contentType = request.headers.get('content-type') ?? ''
    const isMultipart = contentType.includes('multipart/form-data')
    const contentLength = Number(request.headers.get('content-length') ?? 0)
    if (isMultipart && contentLength > 18 * 1024 * 1024) return bad('The selected photos are too large. Choose smaller images and try again.', 413)

    const parsed = isMultipart
      ? await request.formData().catch(() => null)
      : await request.json().catch(() => null)
    if (!parsed || (!(parsed instanceof FormData) && (typeof parsed !== 'object' || Array.isArray(parsed)))) return bad('Invalid request.')
    const body = parsed as FormData | Record<string, unknown>

    // Honeypot: hidden field real visitors never fill. Pretend success for bots.
    if (field(body, 'company')) return NextResponse.json({ ok: true, reference: 'received' })

    const name = field(body, 'name').slice(0, 120)
    const phone = field(body, 'phone').slice(0, 30)
    const email = field(body, 'email').slice(0, 200)
    const zip = field(body, 'zip')
    const city = (field(body, 'city') || (isMultipart ? '' : 'Houston')).slice(0, 80)
    const address = (field(body, 'service_address') || (isMultipart ? '' : 'Address not provided')).slice(0, 300)
    const jobType = (field(body, 'job_type') || (body instanceof FormData ? '' : field(body, 'job'))).slice(0, 120)
    const urgency = field(body, 'urgency')
    const message = field(body, 'message').slice(0, 3000)
    const instructions = field(body, 'additional_instructions').slice(0, 2000)
    const preferredDate = field(body, 'preferred_date')
    const preferredWindow = field(body, 'preferred_window')
    const sourcePath = field(body, 'source_path').slice(0, 300)
    const submissionKey = field(body, 'submission_key') || (isMultipart ? '' : randomUUID())
    const shareConsent = field(body, 'share_consent') === 'true'
    const userAgent = (request.headers.get('user-agent') ?? '').slice(0, 400)

    let issueAnswers: Record<string, string> = {}
    const rawAnswers = body instanceof FormData ? body.get('issue_answers') : body.issue_answers
    if (typeof rawAnswers === 'string') {
      try { issueAnswers = cleanAnswers(JSON.parse(rawAnswers)) } catch { return bad('The problem details were invalid. Please review them and try again.') }
    } else issueAnswers = cleanAnswers(rawAnswers)

    if (name.length < 2) return bad('Please enter your full name.')
    if (phone.replace(/\D/g, '').length < 10) return bad('Please enter a valid phone number.')
    if ((isMultipart && !email) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return bad('Please enter a valid email address.')
    if (!/^7\d{4}$/.test(zip)) return bad('Please enter a valid Houston-area ZIP code.')
    if (isMultipart && !shareConsent) return bad('Please agree to share your request with a service provider assigned to handle it.')
    if (!(CITIES as readonly string[]).includes(city)) return bad('Please choose a supported Houston-area city.')
    if (address.length < 5) return bad('Please enter the service address.')
    if (!jobType || (isMultipart && !(SERVICES as readonly string[]).includes(jobType))) return bad('Please choose the service you need.')
    if (!(URGENCIES as readonly string[]).includes(urgency)) return bad('Please choose how soon you need service.')
    if (preferredDate && (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || preferredDate < houstonToday())) return bad('Please choose today or a future preferred date.')
    if (preferredWindow && !(WINDOWS as readonly string[]).includes(preferredWindow)) return bad('Please choose a valid preferred time window.')
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionKey)) return bad('Please refresh the form and try again.')

    const files = body instanceof FormData
      ? body.getAll('photos').filter((value): value is File => value instanceof File && value.size > 0)
      : []
    if (files.length > MAX_PHOTOS) return bad(`Choose no more than ${MAX_PHOTOS} photos.`)
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_PHOTO_BYTES)) {
      return bad('Each photo must be a JPG, PNG, or WebP image under 5 MB.')
    }
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_PHOTO_BYTES) return bad('The selected photos exceed the 12 MB total limit.')

    const admin = supabaseAdmin()
    const { data: duplicate, error: duplicateError } = await admin.from('leads').select('id').eq('submission_key', submissionKey).maybeSingle()
    if (duplicateError) {
      console.error('lead idempotency check failed:', duplicateError.message)
      return bad('The request form needs a database update before it can accept bookings. Please try again later.', 503)
    }
    if (duplicate) {
      const { error } = await admin.rpc('process_new_lead', { p_lead_id: duplicate.id })
      if (error) console.error('existing lead qualification retry failed:', error.message)
      const { error: emailQueueError } = await admin.rpc('queue_new_lead_emails', { p_lead_id: duplicate.id })
      if (emailQueueError) console.error('existing lead email queue failed:', emailQueueError.message)
      return NextResponse.json({ ok: true, reference: `HGD-${duplicate.id.slice(0, 8).toUpperCase()}` })
    }

    const newId = randomUUID()
    const imagePaths: string[] = []
    for (const file of files) {
      const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
      const path = `${newId}/${randomUUID()}.${extension}`
      const { error } = await admin.storage.from(BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), {
        contentType: file.type,
        cacheControl: '3600',
        upsert: false,
      })
      if (error) {
        if (imagePaths.length) await admin.storage.from(BUCKET).remove(imagePaths)
        console.error('lead photo upload failed:', error.message)
        return bad('A photo could not be uploaded. Please remove it or choose another image and try again.', 500)
      }
      imagePaths.push(path)
    }

    const { data, error } = await admin.from('leads').insert({
      id: newId,
      name,
      phone,
      email,
      zip,
      city,
      service_address: address,
      job_type: jobType,
      urgency,
      message: message || null,
      issue_answers: issueAnswers,
      additional_instructions: instructions || null,
      preferred_date: preferredDate || null,
      preferred_window: preferredWindow || null,
      appointment_status: 'pending',
      submission_key: submissionKey,
      image_paths: imagePaths,
      sharing_consent_at: shareConsent ? new Date().toISOString() : null,
      sharing_consent_version: shareConsent ? 'lead-sharing-v1' : null,
      source_path: sourcePath || null,
      user_agent: userAgent || null,
    }).select('id').single()

    if (error) {
      if (imagePaths.length) await admin.storage.from(BUCKET).remove(imagePaths)
      if (error.code === '23505') {
        const { data: existing } = await admin.from('leads').select('id').eq('submission_key', submissionKey).maybeSingle()
        if (existing) {
          const { error: emailQueueError } = await admin.rpc('queue_new_lead_emails', { p_lead_id: existing.id })
          if (emailQueueError) console.error('raced lead email queue failed:', emailQueueError.message)
          return NextResponse.json({ ok: true, reference: `HGD-${existing.id.slice(0, 8).toUpperCase()}` })
        }
      }
      console.error('lead insert failed:', error.message)
      return bad('We could not save your service request. Please try again.', 500)
    }

    const { error: processingError } = await admin.rpc('process_new_lead', { p_lead_id: data.id })
    if (processingError) console.error('new lead qualification and assignment deferred:', processingError.message)
    const { error: emailQueueError } = await admin.rpc('queue_new_lead_emails', { p_lead_id: data.id })
    if (emailQueueError) console.error('new lead email queue failed:', emailQueueError.message)

    return NextResponse.json({ ok: true, reference: `HGD-${data.id.slice(0, 8).toUpperCase()}` })
  } catch (error) {
    console.error('lead route error:', error)
    return bad('Unexpected error. Please try again.', 500)
  }
}
