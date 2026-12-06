# Project memory

## Product intent & audience

- **MUN Central** — a free, production-grade web platform for Model United Nations conference management (Vite + React + TypeScript).
- Audiences: secretariat/admins, conference organisers, chairs, and delegates; plus a public landing page for newcomers.
- Completed feature set: conference dashboard, organisations (5 membership roles, email-based member management, audit log), conference settings (ruleset, default speaking time, feature toggles incl. voting), committees (types, rooms, topics, chair assignments), delegations/delegates (registration statuses, DB-enforced no-duplicate country allocations, CSV import/export), schedule (filterable by committee), delegate workspace (position paper editor: draft → submit → chair approve/revision notes), resolution builder (preambulatory/operative clauses, immutable version history, submit, approve / request-changes / reject with notes, clause-level amendment editor), chair proceedings (session open/suspend/close, speakers list, speaking timer, attendance, motions, voting UI with guided alphabetical roll call), announcements (conference-wide or per-committee, priority), secretariat dashboard, auth.
- **Self-service delegate voting (new)**: a **Vote** tab in every conference where delegates cast their own For/Against/Abstain votes from their devices during open votes; open votes listed first, closed below; choice changeable until chair closes; respects `voting_enabled` toggle; clear notices when voting disabled or account not linked to a delegate record.

## Brand personality & voice

- Professional, trustworthy tooling for an educational/civic simulation community; messaging emphasises "free platform" accessibility.
- Honest, transparent communication about incomplete features (stated plainly to the user).

## Visual design & UX direction

- Tailwind CSS classes, lucide-react for all icons/logos, `@/` path alias (see `.bolt/prompt` for stack rules).
- Role-aware UI: views adapt to delegate vs chair vs secretariat/organiser.
- Multi-level navigation: dashboard → organisation → conference, with conference tab nav bar (Vote tab now part of it).
- Working utilities embedded in workflow UI (built-in speaking timer, CSV import/export).
- Voting UX pattern: large tap-friendly vote buttons, "N of M" progress counters, collapsible detail lists inside cards — suited to both on-stage chair use and delegate self-voting on phones/laptops.
- Self-vote UX: current choice highlighted with checkmark; explanatory notice states (voting disabled / unlinked account pointing to secretariat) instead of dead ends.
- Amendment UX pattern: section nested inside the resolution view; proposal form picks type (add/amend/strike clause), optional clause-number target, amendment text; proposals listed with status; inline review actions for chairs/secretariat.

## Decisions, constraints & rationale

- Security/review enforcement done at the database level (RLS, allocation uniqueness), not just UI.
- **Roll-call voting architecture**: delegates write only their own vote records via RLS; chairs record votes on delegates' behalf through a secure server-side RPC verifying chair-of-committee/secretariat status, open vote, and delegate membership — authority enforced server-side.
- **Delegate self-voting (new)**: delegates vote through a secure server-side function that identifies them from their signed-in account (never from page-supplied data); verifies open vote, delegate linkage in that conference; re-casting updates the existing record (upsert-style) rather than inserting duplicates so tallies stay accurate. Identity always derived server-side.
- Vote open/close/delete restricted to chairs, committee-assigned users, and secretariat; `voting_enabled` toggle read from outlet context `settings`.
- **Amendment review flow**: delegates/chairs propose amendments (status-tracked), chairs/secretariat accept or reject pending ones, proposers can withdraw; access filtered by existing RLS.
- **Circular RLS policy fix**: resolutions policy checked amendment sponsors which referenced resolutions back → infinite recursion; resolved with a SECURITY DEFINER sponsor-check function breaking the cycle. Prefer SECURITY DEFINER helpers over mutually-referencing policies.
- Speaking timer runs client-side per chair session.
- Resolution versions immutable; history browsed, not edited.
- Typecheck and production build verified passing after major changes; transient import errors during multi-file writes can appear while dev server hot-reloads — confirm against typecheck/build before treating as real.

## Open questions & assumptions

- Notification bell UI not yet built (schema supports notifications).
- Amendment debate/discussion surface: proposals are viewable and reviewable, but no dedicated debate/discussion thread per amendment yet.
- ~~Delegate-facing self-voting view not built~~ — **resolved**: self-service Vote tab shipped; delegates cast from their own devices in parallel with chair roll call.
- Assume Supabase env vars/config are set per the README for local/dev use.