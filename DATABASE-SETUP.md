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
| `app/api/inbox/contractors/route.ts` and `app/api/inbox/contractors/[id]` | Admin contractor setup and activation controls |
| `app/api/inbox/contractors/[id]/coverage` | Transactional service and ZIP coverage replacement |
| `app/api/inbox/assignments/route.ts` | Manual exclusive assignment using the database RPC |
| `app/api/inbox/pricing/route.ts` | Versioned contractor-specific rate management |
| `app/api/inbox/calls/route.ts` | Private contractor call and follow-up records |
| `components/contractor-manager.tsx` | Contractor profile, routing, service-area, capacity, and billing-term controls |
| `components/contractor-pricing-manager.tsx` | Agreed rates and pricing history |
| `components/call-log-form.tsx` | Operator call result and follow-up form |
| `app/lead-inbox/page.tsx` | Private inbox (server-rendered, requires login) |
| `app/lead-inbox/login/page.tsx` | Inbox sign-in page |
| `components/lead-inbox-shell.tsx` | Inbox UI (stats, status dropdowns, CSV) |
| `components/inbox-login.tsx` | Login form |

## Supabase

- Project: `houston-garage-door` (ref `tjehxwvwhweqiegpaynd`, region us-east-1, Free plan)
- Table: `public.leads` remains the single lead store. The original fields remain, with `city, service_address, issue_answers, additional_instructions, preferred_date, preferred_window, appointment_status, submission_key, image_paths` added for booking requests.
- Existing lead statuses remain supported; after the multi-contractor migration, statuses also include qualification, assignment, service, completion, and loss stages.
- RLS is enabled and `anon`/`authenticated` have no access; only the server-side service_role key can read/write.

## Multi-contractor foundation (Phase 1)

`supabase/migrations/20261229000100_multi_contractor_foundation.sql` is an additive migration. It adds contractor profiles, users, services, ZIP coverage, lead qualification fields, exclusive lead assignment history, append-oriented activity, notification logs, contractor pricing, ledger, invoices and line items, disputes, call records, and configurable routing settings. It also adds server-only assignment and qualification RPCs with row locking and a unique active-assignment constraint.

`supabase/migrations/20261230000100_email_only_lead_routing.sql` adds the active email lead handoff queue. Apply this after the multi-contractor migration. Add one or more **team** recipient addresses in `/lead-inbox` to receive newly submitted leads. Add contractor addresses as **manual forwarding** recipients; these only receive a lead when an operator queues a forward, and the homeowner's stored sharing consent is required. Recipient deactivation preserves past email job history.

The migration is **not applied to production** and has not been syntax-checked against a local PostgreSQL instance; Docker/PostgreSQL tooling is not installed in this workspace. Review and validate it against a disposable Supabase development project before applying it anywhere. Applying it to the linked production project requires an explicit deployment decision. No contractor records or prices are seeded.

After the migration is validated and applied to the intended environment, qualified, consented leads can be matched by active status, service, ZIP coverage, configured priority, and available capacity. If no contractor is eligible, the lead remains stored and receives an unassigned activity record. Existing JSON lead callers remain accepted; without recorded sharing consent, their leads stay pending and are not eligible for assignment.

The active lead email worker uses Resend. Set `RESEND_API_KEY` to a sending-scoped API key, `LEAD_EMAIL_FROM` to an address on a verified Resend domain, and `NOTIFICATION_CRON_SECRET` to a random secret. Schedule an authenticated GET to `/api/cron/notifications` (header `Authorization: Bearer <secret>`) to send queued jobs. Until all three are configured, jobs remain queued and the inbox shows Resend setup needed. Use an external scheduler at a short interval and monitor failed jobs in Email routing. The older contractor assignment queue remains inactive for the current business workflow. `ASSIGNMENT_CRON_SECRET` is only for future assignment processing.

The operator inbox's active workflow is email recipient management, manual consent-checked contractor forwarding, and lead status/notes. Existing contractor profiles, portal access, pricing, assignment, disputes, and billing remain under the collapsed future-integration section and are not part of current lead delivery.

After a contractor marks a lead serviced or completed, an operator may create a one-time homeowner confirmation link from the lead card. The token is stored only as a hash, expires after 30 days, and can be used once to confirm completion or open a completion dispute. The link is not sent automatically; copy and share it through an approved contact channel.

To create a contractor account, apply the migration, add the company in the inbox, then use **Contractor portal access** to create a login. The temporary password appears once; share it privately and have the contractor change it in the dashboard. Disable access from the same section. Individual admin logins can be created from **Administrator accounts**; every enabled admin role currently has full operations access. The legacy shared-password login remains available for recovery. Both authenticated portals use one-hour access cookies; MFA, role-specific admin permissions, and durable rate limiting are not implemented.

## Environment variables (`.env.local`, also add in Vercel → Settings → Environment Variables)

```
SUPABASE_URL=https://tjehxwvwhweqiegpaynd.supabase.co
SUPABASE_ANON_KEY=<Supabase anon or publishable key>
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
2. Import into Vercel and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LEAD_INBOX_PASSWORD`, and `LEAD_INBOX_SECRET`. To deliver email, create a Resend account, verify a sender domain, then set `RESEND_API_KEY`, `LEAD_EMAIL_FROM`, and `NOTIFICATION_CRON_SECRET` and schedule `/api/cron/notifications`.
3. `supabase/schema.sql` is an idempotent upgrade script and has been applied to the linked project. It creates a private `lead-photos` bucket; uploads are limited to JPG, PNG, and WebP, with signed inbox links that expire after an hour.
4. Deploy the app. Submit a real request on `/get-quotes` and confirm it appears in `/lead-inbox`. Preferred dates and windows are requests only; the operator must confirm them.

The booking request key has a unique database index, so retries after a network failure return the existing lead reference instead of creating a duplicate. The wizard saves only non-contact draft fields in the browser session; contact details and photos are not stored in browser draft storage.

## Work still required before multi-contractor production use

- Validate and apply the migration in a development Supabase project, then obtain a separate explicit production migration decision.
- Create and verify the Resend account, apply both database migrations, configure the sender and cron secret, and verify a test lead reaches the team inbox before relying on email delivery.
- Configure Supabase Auth for the production project and test account creation, account disable, password changes, and company isolation with disposable records.
- Add generated invoice PDF files and real invoice/payment providers. Current invoice views use browser print/save; payment records represent offline payments only.
- Add automated integration tests using disposable data. No production lead, contractor, invoice, or payment was created for this work.
- The workspace has no local PostgreSQL/Docker tool, so the migration has not been executed or SQL-linted. `pnpm build` validates the Next.js/TypeScript changes only.
