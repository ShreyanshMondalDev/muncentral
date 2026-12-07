import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { MyRoleRow, ConferenceRole, OrgRole } from '@/types/db';

const CONFERENCE_STAFF: ConferenceRole[] = [
  'SECRETARY_GENERAL',
  'DEPUTY_SECRETARY_GENERAL',
  'USG',
];

export interface EffectiveRoles {
  conference: ConferenceRole[];
  committee: string[];
  orgStaff: OrgRole[];
  isSecretariat: boolean;
  isChair: boolean;
  isDelegate: boolean;
  isStaffOverride: boolean;
  loaded: boolean;
}

export function useConferenceRoles(conferenceId: string | undefined): EffectiveRoles {
  const [roles, setRoles] = useState<EffectiveRoles>({
    conference: [],
    committee: [],
    orgStaff: [],
    isSecretariat: false,
    isChair: false,
    isDelegate: false,
    isStaffOverride: false,
    loaded: false,
  });

  const load = useCallback(async () => {
    if (!conferenceId) {
      setRoles((r) => ({ ...r, loaded: true }));
      return;
    }
    const { data, error } = await supabase
      .rpc('get_my_conference_roles', { p_conference_id: conferenceId });
    if (error) {
      setRoles((r) => ({ ...r, loaded: true }));
      return;
    }
    const rows = (data ?? []) as MyRoleRow[];
    const conference: ConferenceRole[] = [];
    const committee: string[] = [];
    const orgStaff: OrgRole[] = [];
    for (const row of rows) {
      if (row.source === 'CONFERENCE') conference.push(row.role as ConferenceRole);
      else if (row.source === 'COMMITTEE') committee.push(row.role);
      else if (row.source === 'ORG_STAFF') orgStaff.push(row.role as OrgRole);
    }
    const isSecretariat =
      conference.some((r) => CONFERENCE_STAFF.includes(r)) ||
      orgStaff.some((r) => ['OWNER', 'ADMIN', 'COORDINATOR'].includes(r));
    const isChair =
      committee.length > 0 ||
      conference.some((r) => ['CHAIR', 'VICE_CHAIR', 'RAPPORTEUR'].includes(r));
    const isDelegate =
      conference.includes('DELEGATE') || conference.includes('HEAD_DELEGATE');
    const isStaffOverride = orgStaff.some((r) => ['OWNER', 'ADMIN', 'COORDINATOR'].includes(r));
    setRoles({
      conference,
      committee,
      orgStaff,
      isSecretariat,
      isChair,
      isDelegate,
      isStaffOverride,
      loaded: true,
    });
  }, [conferenceId]);

  useEffect(() => {
    load();
  }, [load]);

  return roles;
}

export function isStaffRole(role: ConferenceRole): boolean {
  return CONFERENCE_STAFF.includes(role) || ['CHAIR', 'VICE_CHAIR', 'RAPPORTEUR'].includes(role);
}
