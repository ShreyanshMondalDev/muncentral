# Project memory

## Product intent & audience

- **MUN Central** — a free, production-grade web platform for Model United Nations conference management (Vite + React + TypeScript).
- Audiences: secretariat/admins, conference organisers, chairs, and delegates; plus a public landing page for newcomers.
- Completed feature set: conference dashboard, organisations (5 membership roles, email-based member management, audit log), conference settings (ruleset, default speaking time, feature toggles incl. voting), committees (types, rooms, topics, chair assignments), delegations/delegates (registration statuses, DB-enforced no-duplicate country allocations, CSV import/export), schedule (filterable by committee), delegate workspace (position paper editor: draft → submit → chair approve/revision notes), resolution builder (preambulatory/operative clauses, immutable version history, submit, approve / request-changes / reject with notes, clause-level amendment editor), chair proceedings (session open/suspend/close, speakers list, speaking timer, attendance, motions, voting UI with guided alphabetical roll call), announcements, secretariat dashboard, auth.
- **Self-service delegate voting**: a **Vote** tab in every conference where delegates cast their own For/Against/Abstain votes from their devices during open votes; open votes listed first, closed below; choice changeable until chair closes; respects `voting_enabled` toggle.
- **Live tally on Vote tab**: each vote card shows color-coded For/Against/Abstain count tiles, an "N of M votes cast" progress bar against total delegates, and a pulsing "Live tally" indicator while a vote is open (auto-refresh every 5s, immediate refresh after own vote). Chairs already see tallies in proceedings; this brings real-time counts to delegates.

## Brand personality & voice

- Professional, trustworthy tooling for an educational/civic simulation community; messaging emphasises "free platform" accessibility.
- Honest, transparent communication about incomplete features (stated plainly to the user).

## Visual design & UX direction

- Tailwind CSS classes, lucide-react for all icons/logos, `@/` path alias (see `.bolt/prompt` for stack rules).
- Role-aware UI: views adapt to delegate vs chair vs secretariat/organiser.
- Multi-level navigation: dashboard → organisation → conference, with conference tab nav bar (Vote tab included).
- Voting UX pattern: large tap-friendly vote buttons, "N of M" progress counters, collapsible detail lists inside cards — suited to on-stage chair use and delegate self-voting on phones/laptops.
- Live tally pattern: three color-coded count tiles per vote card, slim participation progress bar, pulsing "Live tally" badge only while any vote is open.
- Self-vote UX: current choice highlighted with checkmark; explanatory notice states (voting disabled / unlinked account pointing to secretariat) instead of dead ends.
- Amendment UX pattern: section nested inside the resolution view; proposal form picks type (add/amend/strike clause), optional clause-number target, amendment text; proposals listed with status; inline review actions for chairs/secretariat.

## Decisions, constraints & rationale

- Security/review enforcement done at the database level (RLS, allocation uniqueness), not just UI.
- **Roll-call voting architecture**: delegates write only their own vote records via RLS; chairs record votes on delegates' behalf through a secure server-side RPC verifying chair-of-committee/secretariat status, open vote, and delegate membership — authority enforced server-side.
- **Delegate self-voting**: delegates vote through a secure server-side function that identifies them from their signed-in account (never page-supplied data); verifies open vote and delegate linkage; re-casting upserts rather than inserting duplicates so tallies stay accurate. Identity always derived server-side.
- Vote open/close/delete restricted to chairs, committee-assigned users, and secretariat; `voting_enabled` toggle read from outlet context `settings`.
- **Live tally**: vote records are readable by conference members, so the Vote tab fetches and aggregates counts client-side; polls on a 5s interval while any vote is open plus instant refresh after casting. No realtime subscription used (yet).
- **Schema fact**: votes link to committees **through committee sessions**, not directly — nested queries asking for `votes → committees` fail ("could not find a relationship"); this was a real page-breaking bug on the Vote tab, now fixed (committee abbreviation shown per card).
- **Circular RLS policy fix**: resolutions policy checked amendment sponsors which referenced resolutions back → infinite recursion; resolved with a SECURITY DEFINER sponsor-check function. Prefer SECURITY DEFINER helpers over mutually-referencing policies.
- **Amendment review flow**: delegates/chairs propose amendments (status-tracked), chairs/secretariat accept or reject pending ones, proposers can withdraw; access filtered by existing RLS.
- Speaking timer runs client-side per chair session; resolution versions immutable (history browsed, not edited).
- Typecheck and production build verified passing after major changes; transient import errors during multi-file writes can appear while dev server hot-reloads — confirm against typecheck/build before treating as real.

## Open questions & assumptions

- Notification bell UI not yet built (schema supports notifications).
- Amendment debate/discussion surface: proposals are viewable and reviewable, but no dedicated debate/discussion thread per amendment yet.
- Live tally uses polling rather than Supabase realtime subscriptions — may be worth upgrading if latency/staleness becomes an issue.
- Assume Supabase env vars/config are set per the README for local/dev use.