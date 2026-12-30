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

The migration is **not applied to production** and has not been syntax-checked against a local PostgreSQL instance; Docker/PostgreSQL tooling is not installed in this workspace. Review and validate it against a disposable Supabase development project before applying it anywhere. Applying it to the linked production project requires an explicit deployment decision. No contractor records or prices are seeded.

After the migration is validated and applied to the intended environment, qualified, consented leads can be matched by active status, service, ZIP coverage, configured priority, and available capacity. If no contractor is eligible, the lead remains stored and receives an unassigned activity record. Existing JSON lead callers remain accepted; without recorded sharing consent, their leads stay pending and are not eligible for assignment.

No email/SMS provider or durable notification worker is configured. Assignment records begin in `pending_notification`; the application must not represent that state as a sent message. The inbox shows queue history and permits manual requeue, but requeueing does not send without a worker. `ASSIGNMENT_CRON_SECRET` protects `/api/cron/assignments`; configure an external scheduler after applying the migration to expire unanswered or declined offers, try the next eligible company, and mark invoices overdue. Contractor portal access uses Supabase Auth identities and server-side membership scoping; private tables remain inaccessible to anon/authenticated clients.

The operator inbox supports contractor profiles, routing, pricing, lead follow-up, notifications, portal access, disputes, and billing. Contractor users sign in at `/contractor/login`; accounts are linked to one company and the server scopes their lead, photo, invoice, and ledger access to that company. Owners, managers, and staff each get individual sign-in credentials and see the company dashboard. Contractors can respond to assignments, update job status, add company notes, view billing history, and file lead disputes. Admins can review disputes and issue ledger credits, draft invoices from ledger entries, issue invoices, and record offline payments. Both admin and company invoice pages can print or save the actual invoice view as a PDF through the browser. No invoice email, payment collection, or provider delivery is performed.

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
2. Import into Vercel and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LEAD_INBOX_PASSWORD`, and `LEAD_INBOX_SECRET`. Add `ASSIGNMENT_CRON_SECRET` when scheduling the assignment expiry route.
3. `supabase/schema.sql` is an idempotent upgrade script and has been applied to the linked project. It creates a private `lead-photos` bucket; uploads are limited to JPG, PNG, and WebP, with signed inbox links that expire after an hour.
4. Deploy the app. Submit a real request on `/get-quotes` and confirm it appears in `/lead-inbox`. Preferred dates and windows are requests only; the operator must confirm them.

The booking request key has a unique database index, so retries after a network failure return the existing lead reference instead of creating a duplicate. The wizard saves only non-contact draft fields in the browser session; contact details and photos are not stored in browser draft storage.

## Work still required before multi-contractor production use

- Validate and apply the migration in a development Supabase project, then obtain a separate explicit production migration decision.
- Add durable notification processing, select and configure providers, and protect/retry scheduled work. No outbound message is currently sent.
- Configure Supabase Auth for the production project and test account creation, account disable, password changes, and company isolation with disposable records.
- Add generated invoice PDF files and real invoice/payment providers. Current invoice views use browser print/save; payment records represent offline payments only.
- Add automated integration tests using disposable data. No production lead, contractor, invoice, or payment was created for this work.
- The workspace has no local PostgreSQL/Docker tool, so the migration has not been executed or SQL-linted. `pnpm build` validates the Next.js/TypeScript changes only.
