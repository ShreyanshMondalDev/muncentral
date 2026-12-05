# Project memory

## Product intent & audience

- **MUN Central** — a free, production-grade web platform for Model United Nations conference management (Vite + React + TypeScript).
- Audiences: secretariat/admins, conference organisers, chairs, and delegates; plus a public landing page for newcomers.
- Completed feature set: conference dashboard, organisations (5 membership roles, email-based member management, audit log), conference settings (ruleset name/version, default speaking time, feature toggles), committees (types, rooms, topics, chair assignments), delegations/delegates (registration statuses, country allocations with DB-enforced no-duplicate allocation, CSV import/export), schedule (sessions filterable by committee), delegate workspace (position paper editor: draft → submit → chair approve/revision notes), resolution builder (preambulatory/operative clauses, immutable version history, submit, chair/secretariat approve / request-changes / reject with notes), chair proceedings (session open/suspend/close, speakers list with reorder/mark-done, speaking timer seeded from conference settings, attendance, motions with pass/fail), **voting UI in proceedings** (chairs open votes — free-form question or linked to a committee resolution; guided alphabetical roll call with FOR/AGAINST/ABSTAIN/Skip per delegate, progress indicator, re-asking a delegate updates their choice, live tallies with delegate-count vs committee size and collapsible per-delegate breakdown, close vote to freeze final tally; gated by the conference voting feature toggle), announcements (conference-wide or per-committee, priority), secretariat dashboard (counts, pending papers/resolutions, audit trail), auth (sign-in/sign-up/password reset).
- Backend: Supabase (live database), with row-level security on every table scoped to org/conference roles; administrative actions logged via audit trail.

## Brand personality & voice

- Professional, trustworthy tooling for an educational/civic simulation community; messaging emphasises "free platform" accessibility.
- Honest, transparent communication about incomplete features (stated plainly to the user).

## Visual design & UX direction

- Built with Tailwind CSS classes, lucide-react for all icons/logos, `@/` path alias for modules (see `.bolt/prompt` for stack rules).
- Role-aware UI: views adapt to delegate vs chair vs secretariat/organiser.
- Multi-level navigation pattern: dashboard → organisation → conference, with a conference tab navigation bar covering the section pages.
- Working utilities embedded in the workflow UI (e.g. built-in speaking timer, CSV import/export).
- Voting UX pattern: large tap-friendly vote buttons, "N of M" progress counters, collapsible detail lists inside vote cards — suited to chair use on stage/laptop during committee session.

## Decisions, constraints & rationale

- Voting/security and review enforcement done at the database level (RLS, allocation uniqueness), not just UI-level.
- **Roll-call voting architecture**: delegates can only write their own vote records via RLS; chairs record votes on delegates' behalf through a secure server-side RPC that verifies chair-of-committee or secretariat status, vote still open, and delegate's conference membership — authority enforced server-side.
- Vote open/close/delete restricted to chairs, committee-assigned users, and secretariat; conference `voting_enabled` feature toggle respected (read from outlet context `settings`).
- Speaking timer runs client-side per chair session — matches design intent.
- Resolution versions are immutable; browsing history instead of editing in place.
- Typecheck and production build verified passing; build verified after each major page. Transient import errors during multi-file writes can appear while dev server hot-reloads; confirm against typecheck/build before treating as real.

## Open questions & assumptions

- Notification bell UI not yet built (schema supports notifications).
- Amendments modeled in schema but not editable in the interface.
- Voting records exist in schema and the chair roll-call UI is now built; a delegate-facing self-voting view (outside roll call) is not built.
- Assume Supabase env vars/config are set per the README for local/dev use.