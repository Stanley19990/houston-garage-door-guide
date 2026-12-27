import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const URGENCIES = ['Emergency', 'This week', 'Next month', 'Just researching'] as const

// Lightweight in-memory rate limit (per server instance): 5 submissions / 10 minutes / IP.
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5
const hits = new Map<string, { count: number; reset: number }>()

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS })
    if (hits.size > 5000) {
      for (const [key, value] of hits) if (value.reset < now) hits.delete(key)
    }
    return false
  }
  entry.count += 1
  return entry.count > MAX_PER_WINDOW
}

function bad(error: string) {
  return NextResponse.json({ ok: false, error }, { status: 400 })
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { ok: false, error: 'Too many requests. Please wait a few minutes and try again.' },
        { status: 429 },
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Invalid request.')

    // Honeypot: hidden field real visitors never fill. Pretend success for bots.
    if (typeof body.company === 'string' && body.company.trim() !== '') {
      return NextResponse.json({ ok: true })
    }

    const name = String(body.name ?? '').trim().slice(0, 120)
    const phone = String(body.phone ?? '').trim().slice(0, 30)
    const email = String(body.email ?? '').trim().slice(0, 200)
    const zip = String(body.zip ?? '').trim()
    const jobType = String(body.job_type ?? body.job ?? '').trim().slice(0, 120)
    const urgency = String(body.urgency ?? '').trim()
    const message = String(body.message ?? '').trim().slice(0, 2000)
    const sourcePath = String(body.source_path ?? '').trim().slice(0, 300)
    const userAgent = (request.headers.get('user-agent') ?? '').slice(0, 400)

    if (name.length < 2) return bad('Please enter your name.')
    if (phone.replace(/\D/g, '').length < 10) return bad('Please enter a valid phone number.')
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('Please enter a valid email address or leave it blank.')
    if (!/^7\d{4}$/.test(zip)) return bad('Please enter a valid Houston-area ZIP code.')
    if (!jobType) return bad('Please choose the service you need.')
    if (!(URGENCIES as readonly string[]).includes(urgency)) return bad('Please choose when you need service.')

    const { error } = await supabaseAdmin().from('leads').insert({
      name,
      phone,
      email: email || null,
      zip,
      job_type: jobType,
      urgency,
      message: message || null,
      source_path: sourcePath || null,
      user_agent: userAgent || null,
    })

    if (error) {
      console.error('lead insert failed:', error.message)
      return NextResponse.json({ ok: false, error: 'We could not save your request. Please try again.' }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('lead route error:', error)
    return NextResponse.json({ ok: false, error: 'Unexpected error. Please try again.' }, { status: 500 })
  }
}
