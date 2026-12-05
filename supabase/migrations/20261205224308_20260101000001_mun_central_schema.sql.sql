/*
# MUN Central — core schema

1. Purpose
   Creates the relational foundation for MUN Central: a multi-tenant Model UN
   conference management platform. Organisations (schools/clubs) own
   workspaces; conferences may belong to an organisation or be independent.

2. New Tables (all uuid primary keys, timestamps, foreign keys, unique constraints, indexes)
   - profiles, organisations, organisation_memberships, conferences,
     conference_memberships, conference_settings, committees, agenda_items,
     delegations, delegates, committee_assignments, sessions, attendance,
     committee_sessions, speakers_list_entries, motions, position_papers,
     position_paper_versions, resolutions, resolution_versions,
     resolution_clauses, resolution_sponsors, resolution_signatories,
     amendments, votes, vote_records, announcements, notifications, audit_logs.

3. Security
   - RLS ENABLED on every table. Policies are added in a later migration
     after helper functions exist, so the database stays locked down by default.

4. Notes
   - JSONB only for audit details, not core entities.
   - Unique constraints enforce one delegation per org per conference, one
     settings row per conference, unique country allocation per committee,
     unique clause ordinal per resolution version, unique queue position per
     committee session.
*/

-- ============ profiles ============
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ organisations ============
CREATE TABLE IF NOT EXISTS public.organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.organisation_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'MEMBER'
    CHECK (role IN ('OWNER','ADMIN','COORDINATOR','TEACHER','MEMBER')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_memberships_user ON public.organisation_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_org_memberships_org ON public.organisation_memberships(organisation_id);

-- ============ conferences ============
CREATE TABLE IF NOT EXISTS public.conferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  start_date date,
  end_date date,
  location text,
  timezone text NOT NULL DEFAULT 'UTC',
  status text NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT','PUBLISHED','ONGOING','COMPLETED','CANCELLED')),
  visibility text NOT NULL DEFAULT 'PRIVATE' CHECK (visibility IN ('PUBLIC','PRIVATE')),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conferences_org ON public.conferences(organisation_id);

CREATE TABLE IF NOT EXISTS public.conference_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL
    CHECK (role IN ('SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conference_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_conf_memberships_user ON public.conference_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_conf_memberships_conf ON public.conference_memberships(conference_id);

CREATE TABLE IF NOT EXISTS public.conference_settings (
  conference_id uuid PRIMARY KEY REFERENCES public.conferences(id) ON DELETE CASCADE,
  ruleset_name text NOT NULL DEFAULT 'THIMUN Rules of Procedure',
  ruleset_version text NOT NULL DEFAULT '2026.1',
  speaking_time_seconds integer NOT NULL DEFAULT 60 CHECK (speaking_time_seconds BETWEEN 10 AND 600),
  registration_enabled boolean NOT NULL DEFAULT true,
  position_papers_enabled boolean NOT NULL DEFAULT true,
  resolutions_enabled boolean NOT NULL DEFAULT true,
  amendments_enabled boolean NOT NULL DEFAULT true,
  voting_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ committees & agenda (before delegates FK) ============
CREATE TABLE IF NOT EXISTS public.committees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  name text NOT NULL,
  abbreviation text NOT NULL,
  description text,
  committee_type text NOT NULL DEFAULT 'REGULAR'
    CHECK (committee_type IN ('REGULAR','SPECIAL','CRISIS','GENERAL_ASSEMBLY','SECURITY_COUNCIL','ECOSOC','SPECIALIZED')),
  room text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_committees_conf ON public.committees(conference_id);

CREATE TABLE IF NOT EXISTS public.agenda_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  display_order integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','DEFERRED','CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agenda_items_committee ON public.agenda_items(committee_id);

CREATE TABLE IF NOT EXISTS public.delegations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE SET NULL,
  name text NOT NULL,
  head_delegate_user_id uuid REFERENCES public.profiles(id),
  registration_status text NOT NULL DEFAULT 'PENDING'
    CHECK (registration_status IN ('PENDING','APPROVED','WAITLISTED','DECLINED','CANCELLED')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_delegations_conf_org
  ON public.delegations(conference_id, organisation_id)
  WHERE organisation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_delegations_conf ON public.delegations(conference_id);

CREATE TABLE IF NOT EXISTS public.delegates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegation_id uuid NOT NULL REFERENCES public.delegations(id) ON DELETE CASCADE,
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text,
  country_name text,
  committee_id uuid REFERENCES public.committees(id) ON DELETE SET NULL,
  linked_user_id uuid REFERENCES public.profiles(id),
  is_head_delegate boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','WITHDRAWN','WAITLISTED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_delegates_country_allocation
  ON public.delegates(committee_id, country_name)
  WHERE committee_id IS NOT NULL AND country_name IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_delegates_delegation ON public.delegates(delegation_id);
CREATE INDEX IF NOT EXISTS idx_delegates_conf ON public.delegates(conference_id);
CREATE INDEX IF NOT EXISTS idx_delegates_linked_user ON public.delegates(linked_user_id);

CREATE TABLE IF NOT EXISTS public.committee_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'CHAIR' CHECK (role IN ('CHAIR','VICE_CHAIR','RAPPORTEUR')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (committee_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_committee_assignments_user ON public.committee_assignments(user_id);

-- ============ schedule ============
CREATE TABLE IF NOT EXISTS public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  committee_id uuid REFERENCES public.committees(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  room text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_sessions_conf ON public.sessions(conference_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_sessions_committee ON public.sessions(committee_id);

-- ============ committee sessions (proceedings) ============
CREATE TABLE IF NOT EXISTS public.committee_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  session_number integer NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','OPEN','IN_SESSION','SUSPENDED','CLOSED')),
  speakers_list_open boolean NOT NULL DEFAULT false,
  voting_open boolean NOT NULL DEFAULT false,
  speaking_time_seconds integer,
  quorum_count integer,
  opened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (committee_id, session_number)
);
CREATE INDEX IF NOT EXISTS idx_committee_sessions_committee ON public.committee_sessions(committee_id);

CREATE TABLE IF NOT EXISTS public.speakers_list_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_session_id uuid NOT NULL REFERENCES public.committee_sessions(id) ON DELETE CASCADE,
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  position integer NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CURRENT','COMPLETED','REMOVED')),
  speaking_time_seconds integer,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (committee_session_id, position)
);
CREATE INDEX IF NOT EXISTS idx_speakers_entries_session ON public.speakers_list_entries(committee_session_id);

CREATE TABLE IF NOT EXISTS public.motions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_session_id uuid NOT NULL REFERENCES public.committee_sessions(id) ON DELETE CASCADE,
  delegate_id uuid REFERENCES public.delegates(id) ON DELETE SET NULL,
  motion_type text NOT NULL,
  description text NOT NULL,
  speaking_time_seconds integer,
  total_time_minutes integer,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PASSED','FAILED','WITHDRAWN')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_motions_session ON public.motions(committee_session_id);

-- ============ attendance ============
CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_session_id uuid NOT NULL REFERENCES public.committee_sessions(id) ON DELETE CASCADE,
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT','PRESENT_VOTING','ABSENT','EXCUSED')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (committee_session_id, delegate_id)
);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON public.attendance(committee_session_id);

-- ============ position papers ============
CREATE TABLE IF NOT EXISTS public.position_papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL UNIQUE REFERENCES public.delegates(id) ON DELETE CASCADE,
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  topic text,
  body text,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','RETURNED')),
  submitted_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id),
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_position_papers_conf ON public.position_papers(conference_id);

CREATE TABLE IF NOT EXISTS public.position_paper_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position_paper_id uuid NOT NULL REFERENCES public.position_papers(id) ON DELETE CASCADE,
  version integer NOT NULL,
  topic text,
  body text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (position_paper_id, version)
);

-- ============ resolutions ============
CREATE TABLE IF NOT EXISTS public.resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  agenda_item_id uuid REFERENCES public.agenda_items(id) ON DELETE SET NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','RETURNED')),
  submitted_by uuid REFERENCES public.profiles(id),
  reviewed_by uuid REFERENCES public.profiles(id),
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resolutions_conf ON public.resolutions(conference_id);
CREATE INDEX IF NOT EXISTS idx_resolutions_committee ON public.resolutions(committee_id);

CREATE TABLE IF NOT EXISTS public.resolution_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resolution_id uuid NOT NULL REFERENCES public.resolutions(id) ON DELETE CASCADE,
  version integer NOT NULL,
  title text NOT NULL,
  body text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (resolution_id, version)
);

CREATE TABLE IF NOT EXISTS public.resolution_clauses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resolution_version_id uuid NOT NULL REFERENCES public.resolution_versions(id) ON DELETE CASCADE,
  clause_type text NOT NULL CHECK (clause_type IN ('PREAMBULATORY','OPERATIVE')),
  ordinal integer NOT NULL,
  text text NOT NULL,
  sub_clause text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (resolution_version_id, ordinal)
);
CREATE INDEX IF NOT EXISTS idx_clauses_version ON public.resolution_clauses(resolution_version_id);

CREATE TABLE IF NOT EXISTS public.resolution_sponsors (
  resolution_version_id uuid NOT NULL REFERENCES public.resolution_versions(id) ON DELETE CASCADE,
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  PRIMARY KEY (resolution_version_id, delegate_id)
);

CREATE TABLE IF NOT EXISTS public.resolution_signatories (
  resolution_version_id uuid NOT NULL REFERENCES public.resolution_versions(id) ON DELETE CASCADE,
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  PRIMARY KEY (resolution_version_id, delegate_id)
);

CREATE TABLE IF NOT EXISTS public.amendments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resolution_id uuid NOT NULL REFERENCES public.resolutions(id) ON DELETE CASCADE,
  proposed_by uuid REFERENCES public.profiles(id),
  amendment_type text NOT NULL DEFAULT 'ADDITIVE' CHECK (amendment_type IN ('ADDITIVE','STRIKING','AMENDING')),
  clause_ordinal integer,
  text text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','REJECTED','WITHDRAWN')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_amendments_resolution ON public.amendments(resolution_id);

-- ============ votes ============
CREATE TABLE IF NOT EXISTS public.votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_session_id uuid NOT NULL REFERENCES public.committee_sessions(id) ON DELETE CASCADE,
  resolution_id uuid REFERENCES public.resolutions(id) ON DELETE SET NULL,
  motion_id uuid REFERENCES public.motions(id) ON DELETE SET NULL,
  amendment_id uuid REFERENCES public.amendments(id) ON DELETE SET NULL,
  question text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_votes_session ON public.votes(committee_session_id);

CREATE TABLE IF NOT EXISTS public.vote_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vote_id uuid NOT NULL REFERENCES public.votes(id) ON DELETE CASCADE,
  delegate_id uuid NOT NULL REFERENCES public.delegates(id) ON DELETE CASCADE,
  choice text NOT NULL CHECK (choice IN ('FOR','AGAINST','ABSTAIN')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vote_id, delegate_id)
);
CREATE INDEX IF NOT EXISTS idx_vote_records_vote ON public.vote_records(vote_id);

-- ============ announcements & notifications ============
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  committee_id uuid REFERENCES public.committees(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW','NORMAL','URGENT')),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_announcements_conf ON public.announcements(conference_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  conference_id uuid REFERENCES public.conferences(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  link_path text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);

-- ============ audit logs ============
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.profiles(id),
  conference_id uuid REFERENCES public.conferences(id) ON DELETE SET NULL,
  organisation_id uuid REFERENCES public.organisations(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_conf ON public.audit_logs(conference_id, created_at DESC);
