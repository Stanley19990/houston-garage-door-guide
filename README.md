# Houston Garage Door Guide

A Next.js guide to Houston garage door costs, homeowner safety, a planning estimator, and a private lead inbox.

## What the request form does

Submissions are stored in the project’s Supabase `public.leads` table and appear in `/lead-inbox`. In the current operating mode, the team manages email recipients in the dashboard and manually forwards consented leads to contractor email addresses. New leads are queued for active team recipients. Email delivery uses Resend and remains disabled until `RESEND_API_KEY`, `LEAD_EMAIL_FROM`, and the email routing migration are configured. Queueing a message is not proof of delivery. Contractor portals and automated routing are retained for future integration.

Admin sign-in: open `/lead-inbox/login`. Once signed in, use **Administrator accounts** to add individual admin logins. The legacy shared password can still be used when `LEAD_INBOX_PASSWORD` is configured.

## Setup

1. Install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL, Supabase anon key, service role key, inbox password, and inbox signing secret. The anon key is used server-side for contractor sign-in; do not put the service role key in client code.
3. Run the SQL in `supabase/schema.sql` against your Supabase project.
4. Set `NEXT_PUBLIC_SITE_URL` to the canonical public origin in production.
5. Start locally with `pnpm dev`.

Do not expose `SUPABASE_SERVICE_ROLE_KEY` in client code. Lead and inbox routes use server-side access.

## Pricing

The Houston ranges link to Angi’s published Houston cost pages in the guide. These are third-party planning references, including provider/customer-reported data; this project has not independently surveyed local contractors. Recheck source values before changing the site’s displayed ranges.

## Before opening the form to the public

Configure an actual operator contact channel, decide how long leads are retained, and add a shared persistent login rate limiter if deploying across multiple serverless instances. Login throttling currently uses per-instance memory and is best effort.

## Search visibility

The public sitemap is at `/sitemap.xml`. `robots.txt` allows Google and other search crawlers plus ChatGPT Search (`OAI-SearchBot`); OpenAI’s separate `GPTBot` training crawler is disallowed. There is no special AI-search markup or `llms.txt` file. Set the production domain, verify it in Google Search Console and Bing Webmaster Tools, submit the sitemap, and monitor actual queries and indexing. No ranking position is guaranteed.
