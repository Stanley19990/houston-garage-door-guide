# Lead database setup (web-app layer)

The site is a static Next.js marketing/SEO site plus a small live "web app" layer:
homeowners submit the quote form → the lead is stored in Supabase → you see it in a password-protected inbox.

## What was added

| File | Purpose |
| --- | --- |
| `supabase/schema.sql` | Creates the `public.leads` table (RLS on, no public policies) |
| `lib/supabase-admin.ts` | Server-only Supabase client (service_role key) |
| `lib/inbox-auth.ts` | Signed cookie + password check for the inbox |
| `lib/leads.ts` | Shared lead types |
| `app/api/leads/route.ts` | `POST` quote form submissions (validation, honeypot, in-memory rate limit) |
| `app/api/inbox/login/route.ts` / `logout` | Inbox sign-in / sign-out |
| `app/api/inbox/leads/route.ts` | `PATCH` lead status |
| `app/api/inbox/export/route.ts` | CSV export |
| `app/lead-inbox/page.tsx` | Private inbox (server-rendered, requires login) |
| `app/lead-inbox/login/page.tsx` | Inbox sign-in page |
| `components/lead-inbox-shell.tsx` | Inbox UI (stats, status dropdowns, CSV) |
| `components/inbox-login.tsx` | Login form |

## Supabase

- Project: `houston-garage-door` (ref `tjehxwvwhweqiegpaynd`, region us-east-1, Free plan)
- Table: `public.leads` remains the single lead store. The original fields remain, with `city, service_address, issue_answers, additional_instructions, preferred_date, preferred_window, appointment_status, submission_key, image_paths` added for booking requests.
- `status` values: `new | contacted | quoted | sold | spam`
- RLS is enabled and `anon`/`authenticated` have no access; only the server-side service_role key can read/write.

## Environment variables (`.env.local`, also add in Vercel → Settings → Environment Variables)

```
SUPABASE_URL=https://tjehxwvwhweqiegpaynd.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
LEAD_INBOX_PASSWORD=<inbox password — change if you like>
LEAD_INBOX_SECRET=<random 64-char hex>
```

Never expose the service_role key in client code. `.env.local` is git-ignored.

## Routes

- Public booking page: `/get-quotes` (guided wizard posts multipart data to `/api/leads`)
- Inbox: `/lead-inbox` → redirects to `/lead-inbox/login` until you sign in
- CSV export: `/api/inbox/export` (requires inbox cookie)

## Deploy

1. Push the project to GitHub (or use v0 → Deploy).
2. Import into Vercel, add the 4 env vars above (Production + Preview).
3. `supabase/schema.sql` is an idempotent upgrade script and has been applied to the linked project. It creates a private `lead-photos` bucket; uploads are limited to JPG, PNG, and WebP, with signed inbox links that expire after an hour.
4. Deploy the app. Submit a real request on `/get-quotes` and confirm it appears in `/lead-inbox`. Preferred dates and windows are requests only; the operator must confirm them.

The booking request key has a unique database index, so retries after a network failure return the existing lead reference instead of creating a duplicate. The wizard saves only non-contact draft fields in the browser session; contact details and photos are not stored in browser draft storage.

## Optional next steps

- Email/SMS alert on new leads (e.g. Resend or a webhook from a Supabase database trigger).
- Per-lead notes (`notes` column is already in the table).
- Add a `sold_to` / `buyer` column if you start selling leads to multiple companies.
