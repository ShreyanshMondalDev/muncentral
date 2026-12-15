# Project memory

## Product intent & audience

- **MUN Central** — a free, production-grade web platform for Model United Nations conference management (Vite + React + TypeScript, Supabase backend).
- Audiences: secretariat/admins, organisers, chairs, delegates; plus a public landing page for newcomers.
- Completed feature set: conference dashboard, organisations (5 membership roles, email-based member management, audit log), conference settings (ruleset, default speaking time, feature toggles incl. voting), committees (types, rooms, topics, chair assignments), delegations/delegates (registration statuses, DB-enforced no-duplicate country allocations, CSV import/export), schedule, delegate workspace (position papers), resolution builder (preambulatory/operative clauses, immutable version history, approve/request-changes/reject), chair proceedings (sessions, speakers list, timer, attendance, motions, voting UI with alphabetical roll call), announcements, secretariat dashboard, auth.
- **Delegate self-service voting**: Vote tab per conference; For/Against/Abstain from own device; open votes first; changeable until chair closes; respects `voting_enabled`.
- **Live tally on Vote tab**: color-coded For/Against/Abstain tiles, "N of M votes cast" progress bar, pulsing live indicator (5s poll + refresh after own vote).
- **Lobbying workspace (new)**: delegates view all draft resolutions in their conference during lobbying (not just approved), comment on their own or others' (name-attributed; authors can edit/delete own), and propose live amendments; amendment panel and comments thread update in real time with "live" indicators.
- **Delegate sign-up invitations (new)**: email field when adding a delegate on the Delegations page triggers a sign-up invite email via a deployed secure server function (secretariat/organisers only; invites recorded). Delegate workspace shows country, flag, and committee on first sign-in. Email body itself is the standard Supabase invite; embedding flag/country/committee in the email body needs an email service (e.g. Resend).

## Brand personality & voice

- Professional, trustworthy tooling for an educational/civic simulation community; messaging emphasises "free platform" accessibility.
- Honest, transparent communication about incomplete features (stated plainly to the user).

## Visual design & UX direction

- Tailwind CSS, lucide-react for all icons/logos, `@/` path alias (stack rules in `.bolt/prompt`).
- Role-aware UI: delegate vs chair vs secretariat/organiser views; multi-level navigation (dashboard → organisation → conference) with conference tab nav (Vote tab included).
- Voting UX: large tap-friendly buttons, "N of M" counters, collapsible detail lists — suits on-stage chair use and phone/laptop self-voting.
- Live tally pattern: three color-coded count tiles per card, slim participation bar, pulsing "Live tally" badge only while a vote is open.
- Self-vote UX: current choice checkmarked; explanatory notices (voting disabled / unlinked account) instead of dead ends.
- Comments UX: name-attributed thread per resolution; edit/delete limited to author.
- Live sections carry a subtle "live" indicator when realtime-updated.

## Decisions, constraints & rationale

- Security/review enforcement at the database level (RLS, allocation uniqueness), not just UI.
- **Roll-call voting**: delegates write only their own vote via RLS; chairs record on delegates' behalf via secure RPC verifying chair-of-committee/secretariat, open vote, membership — authority enforced server-side.
- **Delegate self-voting**: secure server function identifies voter from signed-in account (never page data); verifies open vote + linkage; re-cast upserts so tallies stay accurate.
- Vote open/close/delete restricted to chairs, committee-assigned users, secretariat; `voting_enabled` read from outlet context `settings`.
- **Live tally**: votes readable by conference members; Vote tab aggregates client-side, 5s poll while open + instant refresh after casting. No realtime subscription there (yet).
- **Resolution workspace realtime**: amendment panel and comments use Supabase realtime channels to stream proposals/comments; comment access filtered by existing RLS.
- **Invite emails**: sent by deployed secure server function so only secretariat/organisers can trigger; each invite recorded. Country flags are derived from the country name client-side — the `country_flag` column referenced by an earlier file version does not exist in the schema and was reconciled away.
- **Schema fact**: votes link to committees **through committee sessions**, not directly — `votes → committees` nested queries fail ("could not find a relationship"); committee abbreviation fetched via session.
- **Circular RLS fix**: resolutions policy checking amendment sponsors recursed; resolved with a SECURITY DEFINER sponsor-check function. Prefer SECURITY DEFINER helpers over mutually-referencing policies.
- **Amendment review flow**: delegates/chairs propose (status-tracked), chairs/secretariat accept/reject pending, proposers can withdraw.
- Speaking timer runs client-side per chair session; resolution versions immutable (browsed, not edited).
- Fixed defects to remember: (1) invalid `class=` attribute in amendments list (React rejects; must be `className`), (2) amendment-form query had an async lookup passed as a filter so the target-clause dropdown never populated, (3) delegations page referenced non-existent `country_flag` column which broke every "Add delegate" submission.
- Typecheck and production build verified passing after major changes; transient import errors during multi-file writes can appear while dev server hot-reloads — confirm against typecheck/build before treating as real. Dev-server restarts can also surface spurious terminal errors mid-scan.

## Open questions & assumptions

- Notification bell UI not yet built (schema supports notifications).
- Dedicated amendment debate/discussion thread per amendment not built (comments exist at resolution level).
- Invite email body is the standard Supabase invite; embedding country/flag/committee in the email requires connecting an email service (e.g. Resend).
- Live tally uses polling; may upgrade to Supabase realtime if staleness becomes an issue.
- Assume Supabase env vars/config are set per the README for local/dev use.