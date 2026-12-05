# MUN Central

A completely free conference management platform for Model United Nations — built for THIMUN-style
conferences with configurable rules of procedure. Supports independent conferences and
organisation-run (school/club) conferences with contextual, role-based access control enforced at
the database level.

## Stack

- React 18 + TypeScript + Vite + Tailwind CSS
- Supabase (managed PostgreSQL, auth, row-level security)
- react-router-dom for routing, lucide-react for icons

## Features

- **Auth**: email/password sign-up, sign-in, sign-out, password reset email
- **Organisations**: workspaces for schools/clubs with OWNER/ADMIN/COORDINATOR/TEACHER/MEMBER roles
- **Conferences**: independent or organisation-owned; slug, dates, location, timezone, visibility, status
- **Conference settings**: ruleset name/version, default speaking time, feature toggles
  (registration, position papers, resolutions, amendments, voting)
- **Conference roles**: SECRETARY_GENERAL, DEPUTY_SECRETARY_GENERAL, USG, CHAIR, VICE_CHAIR,
  RAPPORTEUR, HEAD_DELEGATE, DELEGATE, OBSERVER — enforced via RLS, not just UI
- **Committees & agenda**: committees with type/room/order, agenda topics, chair assignments
- **Delegations & delegates**: registration status, country allocation with duplicate prevention,
  CSV import/export
- **Schedule**: sessions with rooms/times/status, filterable by committee
- **Delegate workspace**: my country/committee, position paper draft/submit/review cycle,
  upcoming sessions, announcements
- **Resolutions**: structured clause editor (preambulatory/operative), immutable version history,
  sponsor submission workflow, chair/secretariat approve/return/reject with notes
- **Committee proceedings**: committee sessions with speakers list (add/reorder/complete),
  built-in speaking timer, attendance, motions & points, session state
- **Announcements**: conference-wide or committee-specific, with priority
- **Secretariat dashboard**: at-a-glance counts, pending papers/resolutions, audit trail
- **Audit log**: administrative actions recorded via a controlled RPC

## Setup

1. **Environment variables** (already provisioned in Bolt):

   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```

   The anon key is safe to expose to the browser — all authorization is enforced by row-level
   security in the database, never by hiding data in the client. The service-role key stays
   server-side and is not used by the frontend.

2. **Database**: all schema lives in `supabase/migrations/` and is applied through the Supabase
   MCP migration tooling. The migrations are idempotent and include:

   - `20260101000001_mun_central_schema.sql` — tables, constraints, indexes
   - `20260101000002_authz_helpers.sql` — role-check helpers, audit RPC, profile trigger
   - `20260101000003_rls_policies_part1.sql` / `_part2.sql` — row-level security policies
   - `20260101000004_views_rpcs.sql` — reporting views and slug helpers
   - `20260101000005_find_profile_by_email.sql` — admin member-lookup RPC

## Security notes

- Every table has RLS enabled with scoped policies (no `USING (true)` shortcuts on private data).
- Role checks use SECURITY DEFINER helper functions with locked `search_path`.
- `audit_logs` can only be inserted through the `log_audit` RPC; direct inserts are blocked.
- Delegate records and position papers are only visible to conference staff, the owning
  organisation, and the linked delegate.
- Resolution versions and position paper versions are immutable once written.
- Minimal personal data is collected: display name only in `profiles`; delegate emails are
  optional and never exposed to other delegates through app queries.

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build
npm run typecheck
```

## Deployment

Build with `npm run build` and serve the `dist/` folder from any static host. Point the
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` environment variables at your Supabase project.
Configure Supabase Auth redirect URLs to include your deployed domain for password-reset links.
