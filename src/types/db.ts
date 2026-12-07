export type OrgRole =
  | 'OWNER'
  | 'ADMIN'
  | 'COORDINATOR'
  | 'TEACHER'
  | 'MEMBER';

export type ConferenceRole =
  | 'SECRETARY_GENERAL'
  | 'DEPUTY_SECRETARY_GENERAL'
  | 'USG'
  | 'CHAIR'
  | 'VICE_CHAIR'
  | 'RAPPORTEUR'
  | 'HEAD_DELEGATE'
  | 'DELEGATE'
  | 'OBSERVER';

export type ConferenceStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'ONGOING'
  | 'COMPLETED'
  | 'CANCELLED';

export type RegistrationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'WAITLISTED'
  | 'DECLINED'
  | 'CANCELLED';

export type CommitteeType =
  | 'REGULAR'
  | 'SPECIAL'
  | 'CRISIS'
  | 'GENERAL_ASSEMBLY'
  | 'SECURITY_COUNCIL'
  | 'ECOSOC'
  | 'SPECIALIZED';

export type PaperStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'RETURNED';

export type ResolutionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED';

export interface Profile {
  id: string;
  display_name: string;
  created_at: string;
  updated_at: string;
}

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganisationMembership {
  id: string;
  organisation_id: string;
  user_id: string;
  role: OrgRole;
  created_at: string;
  profile?: Profile;
}

export interface Conference {
  id: string;
  organisation_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
  timezone: string;
  status: ConferenceStatus;
  visibility: 'PUBLIC' | 'PRIVATE';
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConferenceMembership {
  id: string;
  conference_id: string;
  user_id: string;
  role: ConferenceRole;
  created_at: string;
  profile?: Profile;
}

export interface ConferenceSettings {
  conference_id: string;
  ruleset_name: string;
  ruleset_version: string;
  speaking_time_seconds: number;
  registration_enabled: boolean;
  position_papers_enabled: boolean;
  resolutions_enabled: boolean;
  amendments_enabled: boolean;
  voting_enabled: boolean;
}

export interface Delegation {
  id: string;
  conference_id: string;
  organisation_id: string | null;
  name: string;
  head_delegate_user_id: string | null;
  registration_status: RegistrationStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Delegate {
  id: string;
  delegation_id: string;
  conference_id: string;
  full_name: string;
  email: string | null;
  country_name: string | null;
  country_flag?: string | null;
  committee_id: string | null;
  linked_user_id: string | null;
  is_head_delegate: boolean;
  status: 'ACTIVE' | 'WITHDRAWN' | 'WAITLISTED';
  created_at: string;
  updated_at: string;
}

export interface Committee {
  id: string;
  conference_id: string;
  name: string;
  abbreviation: string;
  description: string | null;
  committee_type: CommitteeType;
  room: string | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface AgendaItem {
  id: string;
  committee_id: string;
  title: string;
  description: string | null;
  display_order: number;
  status: 'PENDING' | 'ACTIVE' | 'DEFERRED' | 'CLOSED';
  created_at: string;
  updated_at: string;
}

export interface CommitteeAssignment {
  id: string;
  committee_id: string;
  user_id: string;
  role: 'CHAIR' | 'VICE_CHAIR' | 'RAPPORTEUR';
  created_at: string;
  profile?: Profile;
}

export interface Session {
  id: string;
  conference_id: string;
  committee_id: string | null;
  name: string;
  description: string | null;
  room: string | null;
  starts_at: string;
  ends_at: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  created_at: string;
  updated_at: string;
}

export interface CommitteeSession {
  id: string;
  committee_id: string;
  session_number: number;
  status: 'PENDING' | 'OPEN' | 'IN_SESSION' | 'SUSPENDED' | 'CLOSED';
  speakers_list_open: boolean;
  voting_open: boolean;
  speaking_time_seconds: number | null;
  quorum_count: number | null;
  opened_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpeakerEntry {
  id: string;
  committee_session_id: string;
  delegate_id: string;
  position: number;
  status: 'PENDING' | 'CURRENT' | 'COMPLETED' | 'REMOVED';
  speaking_time_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  full_name?: string;
  country_name?: string | null;
}

export interface Motion {
  id: string;
  committee_session_id: string;
  delegate_id: string | null;
  motion_type: string;
  description: string;
  speaking_time_seconds: number | null;
  total_time_minutes: number | null;
  status: 'PENDING' | 'PASSED' | 'FAILED' | 'WITHDRAWN';
  created_at: string;
  updated_at: string;
}

export interface Attendance {
  id: string;
  committee_session_id: string;
  delegate_id: string;
  status: 'PRESENT' | 'PRESENT_VOTING' | 'ABSENT' | 'EXCUSED';
  recorded_at: string;
}

export interface PositionPaper {
  id: string;
  delegate_id: string;
  conference_id: string;
  committee_id: string;
  topic: string | null;
  body: string | null;
  status: PaperStatus;
  submitted_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface PositionPaperVersion {
  id: string;
  position_paper_id: string;
  version: number;
  topic: string | null;
  body: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Resolution {
  id: string;
  conference_id: string;
  committee_id: string;
  agenda_item_id: string | null;
  title: string;
  status: ResolutionStatus;
  submitted_by: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResolutionVersion {
  id: string;
  resolution_id: string;
  version: number;
  title: string;
  body: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ResolutionClause {
  id: string;
  resolution_version_id: string;
  clause_type: 'PREAMBULATORY' | 'OPERATIVE';
  ordinal: number;
  text: string;
  sub_clause: string | null;
  created_at: string;
}

export interface ResolutionSponsor {
  resolution_version_id: string;
  delegate_id: string;
}

export interface ResolutionSignatory {
  resolution_version_id: string;
  delegate_id: string;
}

export interface Announcement {
  id: string;
  conference_id: string;
  committee_id: string | null;
  title: string;
  body: string;
  priority: 'LOW' | 'NORMAL' | 'URGENT';
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  conference_id: string | null;
  title: string;
  body: string | null;
  link_path: string | null;
  read_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string | null;
  conference_id: string | null;
  organisation_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface ResolutionComment {
  id: string;
  resolution_id: string;
  author_user_id: string;
  body: string;
  created_at: string;
  profile?: Profile | null;
}

export interface DelegateInvite {
  id: string;
  conference_id: string;
  delegate_id: string;
  email: string;
  invited_by: string | null;
  status: 'SENT' | 'FAILED';
  invited_at: string;
}

export interface MyRoleRow {
  role: string;
  source: 'CONFERENCE' | 'ORG_STAFF' | 'COMMITTEE';
}

export interface Vote {
  id: string;
  committee_session_id: string;
  resolution_id: string | null;
  motion_id: string | null;
  amendment_id: string | null;
  question: string;
  status: 'OPEN' | 'CLOSED';
  created_at: string;
  updated_at: string;
}

export interface VoteRecord {
  id: string;
  vote_id: string;
  delegate_id: string;
  choice: 'FOR' | 'AGAINST' | 'ABSTAIN';
  created_at: string;
}
