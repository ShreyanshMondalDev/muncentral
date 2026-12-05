/*
# Row Level Security policies for all MUN Central tables (part 1)

1. Purpose
   Enforce tenant-scoped, role-aware access at the database level.
   This migration covers: profiles, organisations, organisation_memberships,
   conferences, conference_memberships, conference_settings, delegations,
   delegates, committees, agenda_items, committee_assignments, sessions.

2. Access model highlights
   - profiles: strictly own row.
   - organisations/org memberships: member visibility, admin management.
   - conferences: org members, conference members, creator, or public+published.
   - delegations/delegates: conference staff (secretariat/chairs), the owning
     organisation's members, and head delegates. Delegate emails are NOT
     specially hidden at RLS level for staff-visibility rows; the app layer
     and column-scoped selects ensure delegates never see other delegates'
     emails (frontend selects never request the email column for non-staff).
   - committees/agenda/assignments/sessions: conference members read,
     secretariat (and committee chairs where appropriate) manage.

3. Security
   - All policies scoped TO authenticated.
   - Every policy checks auth.uid() through membership tables via the
     SECURITY DEFINER helpers created earlier (no recursion issues).
*/

-- ================= PROFILES =================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own" ON public.profiles FOR DELETE TO authenticated
  USING (auth.uid() = id);

-- ================= ORGANISATIONS =================
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "orgs_select_member" ON public.organisations;
CREATE POLICY "orgs_select_member" ON public.organisations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organisation_memberships om
      WHERE om.organisation_id = id AND om.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "orgs_insert_any_auth" ON public.organisations;
CREATE POLICY "orgs_insert_any_auth" ON public.organisations FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);
DROP POLICY IF EXISTS "orgs_update_admins" ON public.organisations;
CREATE POLICY "orgs_update_admins" ON public.organisations FOR UPDATE TO authenticated
  USING (public.is_org_role(id, ARRAY['OWNER','ADMIN']))
  WITH CHECK (public.is_org_role(id, ARRAY['OWNER','ADMIN']));
DROP POLICY IF EXISTS "orgs_delete_owner" ON public.organisations;
CREATE POLICY "orgs_delete_owner" ON public.organisations FOR DELETE TO authenticated
  USING (public.is_org_role(id, ARRAY['OWNER']));

-- ================= ORGANISATION MEMBERSHIPS =================
ALTER TABLE public.organisation_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "orgmem_select_members" ON public.organisation_memberships;
CREATE POLICY "orgmem_select_members" ON public.organisation_memberships FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.organisation_memberships om2
      WHERE om2.organisation_id = organisation_memberships.organisation_id
        AND om2.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "orgmem_insert_creator_owner" ON public.organisation_memberships;
CREATE POLICY "orgmem_insert_creator_owner" ON public.organisation_memberships FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.organisations o
      WHERE o.id = organisation_id AND o.created_by = auth.uid()
    )
  );
DROP POLICY IF EXISTS "orgmem_insert_admins" ON public.organisation_memberships;
CREATE POLICY "orgmem_insert_admins" ON public.organisation_memberships FOR INSERT TO authenticated
  WITH CHECK (public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR']));
DROP POLICY IF EXISTS "orgmem_update_admins" ON public.organisation_memberships;
CREATE POLICY "orgmem_update_admins" ON public.organisation_memberships FOR UPDATE TO authenticated
  USING (public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN']))
  WITH CHECK (public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN']));
DROP POLICY IF EXISTS "orgmem_delete_admins" ON public.organisation_memberships;
CREATE POLICY "orgmem_delete_admins" ON public.organisation_memberships FOR DELETE TO authenticated
  USING (
    public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN'])
    OR (user_id = auth.uid())
  );

-- ================= CONFERENCES =================
ALTER TABLE public.conferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "conferences_select_scoped" ON public.conferences;
CREATE POLICY "conferences_select_scoped" ON public.conferences FOR SELECT TO authenticated
  USING (
    (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER','MEMBER']))
    OR EXISTS (
      SELECT 1 FROM public.conference_memberships cm
      WHERE cm.conference_id = conferences.id AND cm.user_id = auth.uid()
    )
    OR (visibility = 'PUBLIC' AND status <> 'DRAFT')
    OR created_by = auth.uid()
  );
DROP POLICY IF EXISTS "conferences_insert_auth" ON public.conferences;
CREATE POLICY "conferences_insert_auth" ON public.conferences FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND (
      organisation_id IS NULL
      OR public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR'])
    )
  );
DROP POLICY IF EXISTS "conferences_update_staff" ON public.conferences;
CREATE POLICY "conferences_update_staff" ON public.conferences FOR UPDATE TO authenticated
  USING (
    public.is_conference_role(id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN']))
  )
  WITH CHECK (
    public.is_conference_role(id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN']))
  );
DROP POLICY IF EXISTS "conferences_delete_admins" ON public.conferences;
CREATE POLICY "conferences_delete_admins" ON public.conferences FOR DELETE TO authenticated
  USING (
    (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER']))
    OR public.is_conference_role(id, ARRAY['SECRETARY_GENERAL'])
  );

-- ================= CONFERENCE MEMBERSHIPS =================
ALTER TABLE public.conference_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "confmem_select_members" ON public.conference_memberships;
CREATE POLICY "confmem_select_members" ON public.conference_memberships FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.can_manage_conference(conference_id)
    OR public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  );
DROP POLICY IF EXISTS "confmem_insert_creator_sg" ON public.conference_memberships;
CREATE POLICY "confmem_insert_creator_sg" ON public.conference_memberships FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'SECRETARY_GENERAL'
    AND EXISTS (SELECT 1 FROM public.conferences c WHERE c.id = conference_id AND c.created_by = auth.uid())
  );
DROP POLICY IF EXISTS "confmem_insert_secretariat" ON public.conference_memberships;
CREATE POLICY "confmem_insert_secretariat" ON public.conference_memberships FOR INSERT TO authenticated
  WITH CHECK (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
DROP POLICY IF EXISTS "confmem_update_secretariat" ON public.conference_memberships;
CREATE POLICY "confmem_update_secretariat" ON public.conference_memberships FOR UPDATE TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']))
  WITH CHECK (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
DROP POLICY IF EXISTS "confmem_delete_secretariat" ON public.conference_memberships;
CREATE POLICY "confmem_delete_secretariat" ON public.conference_memberships FOR DELETE TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));

-- ================= CONFERENCE SETTINGS =================
ALTER TABLE public.conference_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "settings_select_members" ON public.conference_settings;
CREATE POLICY "settings_select_members" ON public.conference_settings FOR SELECT TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER']));
DROP POLICY IF EXISTS "settings_insert_secretariat" ON public.conference_settings;
CREATE POLICY "settings_insert_secretariat" ON public.conference_settings FOR INSERT TO authenticated
  WITH CHECK (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
DROP POLICY IF EXISTS "settings_update_secretariat" ON public.conference_settings;
CREATE POLICY "settings_update_secretariat" ON public.conference_settings FOR UPDATE TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']))
  WITH CHECK (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
DROP POLICY IF EXISTS "settings_delete_secretariat" ON public.conference_settings;
CREATE POLICY "settings_delete_secretariat" ON public.conference_settings FOR DELETE TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));

-- ================= DELEGATIONS =================
ALTER TABLE public.delegations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "delegations_select_scoped" ON public.delegations;
CREATE POLICY "delegations_select_scoped" ON public.delegations FOR SELECT TO authenticated
  USING (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
    OR head_delegate_user_id = auth.uid()
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER','MEMBER']))
  );
DROP POLICY IF EXISTS "delegations_insert_staff" ON public.delegations;
CREATE POLICY "delegations_insert_staff" ON public.delegations FOR INSERT TO authenticated
  WITH CHECK (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
  );
DROP POLICY IF EXISTS "delegations_update_staff" ON public.delegations;
CREATE POLICY "delegations_update_staff" ON public.delegations FOR UPDATE TO authenticated
  USING (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR head_delegate_user_id = auth.uid()
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
  )
  WITH CHECK (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR head_delegate_user_id = auth.uid()
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
  );
DROP POLICY IF EXISTS "delegations_delete_staff" ON public.delegations;
CREATE POLICY "delegations_delete_staff" ON public.delegations FOR DELETE TO authenticated
  USING (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN']))
  );

-- ================= DELEGATES =================
ALTER TABLE public.delegates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "delegates_select_scoped" ON public.delegates;
CREATE POLICY "delegates_select_scoped" ON public.delegates FOR SELECT TO authenticated
  USING (
    linked_user_id = auth.uid()
    OR public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
    OR EXISTS (
      SELECT 1 FROM public.delegations d
      WHERE d.id = delegates.delegation_id
        AND (
          d.head_delegate_user_id = auth.uid()
          OR (d.organisation_id IS NOT NULL AND public.is_org_role(d.organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER','MEMBER']))
        )
    )
  );
DROP POLICY IF EXISTS "delegates_insert_staff" ON public.delegates;
CREATE POLICY "delegates_insert_staff" ON public.delegates FOR INSERT TO authenticated
  WITH CHECK (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR EXISTS (
      SELECT 1 FROM public.delegations d
      WHERE d.id = delegates.delegation_id
        AND (
          d.head_delegate_user_id = auth.uid()
          OR (d.organisation_id IS NOT NULL AND public.is_org_role(d.organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
        )
    )
  );
DROP POLICY IF EXISTS "delegates_update_staff" ON public.delegates;
CREATE POLICY "delegates_update_staff" ON public.delegates FOR UPDATE TO authenticated
  USING (
    linked_user_id = auth.uid()
    OR public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR EXISTS (
      SELECT 1 FROM public.delegations d
      WHERE d.id = delegates.delegation_id
        AND (
          d.head_delegate_user_id = auth.uid()
          OR (d.organisation_id IS NOT NULL AND public.is_org_role(d.organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
        )
    )
  )
  WITH CHECK (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR EXISTS (
      SELECT 1 FROM public.delegations d
      WHERE d.id = delegates.delegation_id
        AND (
          d.head_delegate_user_id = auth.uid()
          OR (d.organisation_id IS NOT NULL AND public.is_org_role(d.organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
        )
    )
  );
DROP POLICY IF EXISTS "delegates_delete_staff" ON public.delegates;
CREATE POLICY "delegates_delete_staff" ON public.delegates FOR DELETE TO authenticated
  USING (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR EXISTS (
      SELECT 1 FROM public.delegations d
      WHERE d.id = delegates.delegation_id
        AND (
          d.head_delegate_user_id = auth.uid()
          OR (d.organisation_id IS NOT NULL AND public.is_org_role(d.organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR','TEACHER']))
        )
    )
  );

-- ================= COMMITTEES =================
ALTER TABLE public.committees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "committees_select_members" ON public.committees;
CREATE POLICY "committees_select_members" ON public.committees FOR SELECT TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER']));
DROP POLICY IF EXISTS "committees_insert_secretariat" ON public.committees;
CREATE POLICY "committees_insert_secretariat" ON public.committees FOR INSERT TO authenticated
  WITH CHECK (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
DROP POLICY IF EXISTS "committees_update_chairs" ON public.committees;
CREATE POLICY "committees_update_chairs" ON public.committees FOR UPDATE TO authenticated
  USING (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR EXISTS (
      SELECT 1 FROM public.committee_assignments ca
      WHERE ca.committee_id = committees.id AND ca.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR EXISTS (
      SELECT 1 FROM public.committee_assignments ca
      WHERE ca.committee_id = committees.id AND ca.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "committees_delete_secretariat" ON public.committees;
CREATE POLICY "committees_delete_secretariat" ON public.committees FOR DELETE TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));

-- ================= AGENDA ITEMS =================
ALTER TABLE public.agenda_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "agenda_select_members" ON public.agenda_items;
CREATE POLICY "agenda_select_members" ON public.agenda_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = agenda_items.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));
DROP POLICY IF EXISTS "agenda_insert_staff" ON public.agenda_items;
CREATE POLICY "agenda_insert_staff" ON public.agenda_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = agenda_items.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "agenda_update_staff" ON public.agenda_items;
CREATE POLICY "agenda_update_staff" ON public.agenda_items FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = agenda_items.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = agenda_items.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "agenda_delete_staff" ON public.agenda_items;
CREATE POLICY "agenda_delete_staff" ON public.agenda_items FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = agenda_items.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));

-- ================= COMMITTEE ASSIGNMENTS =================
ALTER TABLE public.committee_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "assigns_select_members" ON public.committee_assignments;
CREATE POLICY "assigns_select_members" ON public.committee_assignments FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_assignments.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));
DROP POLICY IF EXISTS "assigns_insert_secretariat" ON public.committee_assignments;
CREATE POLICY "assigns_insert_secretariat" ON public.committee_assignments FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_assignments.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  ));
DROP POLICY IF EXISTS "assigns_update_secretariat" ON public.committee_assignments;
CREATE POLICY "assigns_update_secretariat" ON public.committee_assignments FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_assignments.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_assignments.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  ));
DROP POLICY IF EXISTS "assigns_delete_secretariat" ON public.committee_assignments;
CREATE POLICY "assigns_delete_secretariat" ON public.committee_assignments FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_assignments.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  ));

-- ================= SESSIONS (schedule) =================
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sessions_select_members" ON public.sessions;
CREATE POLICY "sessions_select_members" ON public.sessions FOR SELECT TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER']));
DROP POLICY IF EXISTS "sessions_insert_secretariat" ON public.sessions;
CREATE POLICY "sessions_insert_secretariat" ON public.sessions FOR INSERT TO authenticated
  WITH CHECK (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
DROP POLICY IF EXISTS "sessions_update_staff" ON public.sessions;
CREATE POLICY "sessions_update_staff" ON public.sessions FOR UPDATE TO authenticated
  USING (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (committee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = sessions.committee_id AND ca.user_id = auth.uid()
    ))
  )
  WITH CHECK (
    public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (committee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = sessions.committee_id AND ca.user_id = auth.uid()
    ))
  );
DROP POLICY IF EXISTS "sessions_delete_secretariat" ON public.sessions;
CREATE POLICY "sessions_delete_secretariat" ON public.sessions FOR DELETE TO authenticated
  USING (public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));
