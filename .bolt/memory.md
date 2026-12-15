# Project memory

## Product intent & audience

- **MUN Central** — free, production-grade web platform for Model UN conference management (Vite + React + TypeScript, Supabase backend).
- Audiences: secretariat/admins, organisers, chairs, delegates; public landing page for newcomers.
- Completed features: conference dashboard, organisations (5 membership roles, email member management, audit log), conference settings (ruleset, default speaking time, feature toggles incl. voting), committees (types, rooms, topics, chair assignments), delegations/delegates (registration statuses, DB-enforced no-duplicate country allocations, CSV import/export), schedule, delegate workspace (position papers), resolution builder (preambulatory/operative clauses, immutable version history, approve/request-changes/reject), chair proceedings (sessions, speakers list, timer, attendance, motions, voting UI with alphabetical roll call), announcements, secretariat dashboard, auth.
- **Delegate self-service voting**: Vote tab per conference; For/Against/Abstain from own device; open votes first; changeable until chair closes; respects `voting_enabled`.
- **Live tally on Vote tab**: color-coded For/Against/Abstain tiles, "N of M votes cast" progress bar, pulsing live indicator (5s poll + refresh after own vote).
- **Lobbying workspace**: delegates view all draft resolutions during lobbying, comment on any (name-attributed; authors can edit/delete own), propose live amendments; panel and thread update in real time.
- **Delegate invitations via Resend**: sent by deployed secure server function through Resend when `RESEND_API_KEY` secret is configured; falls back to standard Supabase invite otherwise. Emails personalized (name, country, flag, committee) with single-use password-creation button.

## Brand personality & voice

- Professional, trustworthy tooling for an educational/civic simulation community; messaging emphasises "free platform" accessibility.
- Honest, transparent communication about incomplete features.

## Visual design & UX direction

- Tailwind CSS, lucide-react for all icons/logos, `@/` path alias (stack rules in `.bolt/prompt`).
- Role-aware UI (delegate vs chair vs secretariat/organiser); multi-level navigation (dashboard → organisation → conference) with conference tab nav (Vote tab included).
- Voting UX: large tap-friendly buttons, "N of M" counters, collapsible detail lists — suits on-stage chair use and phone/laptop self-voting.
- Live tally pattern: three color-coded tiles per card, slim participation bar, pulsing "Live tally" badge only while a vote is open.
- Self-vote UX: current choice checkmarked; explanatory notices (voting disabled / unlinked account) instead of dead ends.
- Comments: name-attributed thread per resolution; edit/delete limited to author. Live sections carry a subtle "live" indicator when realtime-updated.

## Decisions, constraints & rationale

- Security/review enforcement at the database level (RLS, allocation uniqueness), not just UI.
- **Roll-call voting**: delegates write only their own vote via RLS; chairs record on delegates' behalf via secure RPC verifying chair-of-committee/secretariat, open vote, membership — enforced server-side.
- **Self-voting**: secure server function identifies voter from signed-in account (never page data); verifies open vote + linkage; re-cast upserts keep tallies accurate.
- Vote open/close/delete restricted to chairs, committee-assigned users, secretariat; `voting_enabled` read from outlet context `settings`.
- **Email sending: Resend chosen over Gmail/SMTP** (user asked about Gmail). Rationale: Gmail's ~500/day cap and spam-filter risk for batch invites, personal-address deliverability issues (school inboxes), app-password security exposure, and no fit with the Resend API path. Free tier 100/day / 3,000/month deemed sufficient; domain verification fixes deliverability properly.
- **Resend integration**: server function checks for the secret at send time, Supabase invite as fallback; personalized body renders in the email itself. Secrets available to functions immediately, no redeploy.
- **Deliverability (user-side)**: Resend account + API key stored as secret; domain verified via DNS records in Bolt (Settings → Cloud → Custom domains). Until verified, sends use Resend's shared test address, restricted to account owner's email.
- **Schema fact**: votes link to committees through committee sessions, not directly — `votes → committees` nested queries fail; committee abbreviation fetched via session. Country flags derived from country name client-side (no `country_flag` column).
- **Circular RLS fix**: sponsor-check recursion resolved with a SECURITY DEFINER helper; prefer that over mutually-referencing policies.
- **Amendment review flow**: delegates/chairs propose (status-tracked), chairs/secretariat accept/reject, proposers withdraw.
- Speaking timer runs client-side per chair session; resolution versions immutable.
- Fixed defects: `class=` → `className` in amendments list; async lookup passed as filter broke target-clause dropdown; delegations page referencing non-existent `country_flag` broke "Add delegate".
- Typecheck and production build verified after major changes; transient dev-server import errors during multi-file writes can be spurious — confirm via typecheck/build.

## Open questions & assumptions

- Notification bell UI not yet built (schema supports notifications).
- Per-amendment discussion thread not built (comments exist at resolution level).
- Resend domain verification/DNS pending user action; personalized invites won't reach arbitrary recipients until verified.
- Live tally uses polling; may upgrade to Supabase realtime if staleness becomes an issue.
- If email volume ever outgrows Resend's free tier, paid Resend is the planned path (not Gmail).
- Assume Supabase env vars/config set per README for local/dev use.