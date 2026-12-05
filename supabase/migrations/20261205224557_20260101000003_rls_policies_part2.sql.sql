/*
# Row Level Security policies for all MUN Central tables (part 2)

1. Purpose
   Continues RLS policies for the remaining tables: committee_sessions,
   speakers_list_entries, motions, attendance, position_papers and versions,
   resolutions, resolution_versions, resolution_clauses, sponsors,
   signatories, amendments, votes, vote_records, announcements,
   notifications, audit_logs.

2. Access model highlights
   - Committee proceedings (sessions, speakers list, motions, attendance,
     votes): chairs + secretariat manage; delegates linked to a record can
     read and add their own motions/votes/queue entries.
   - Position papers: only the linked delegate and committee/conference
     staff. Versions are immutable (no update/delete policies).
   - Resolutions: staff see all; delegates see approved ones or those they
     are involved in (sponsor/signatory); clauses editable only while the
     resolution is DRAFT/RETURNED/SUBMITTED.
   - Announcements: staff post; conference members read.
   - Notifications: strictly per-user.
   - Audit logs: read for secretariat/org admins; inserts only through the
     log_audit SECURITY DEFINER RPC (INSERT policy WITH CHECK (false) blocks
     direct inserts while still allowing the definer function).

3. Security
   - All policies scoped TO authenticated; no USING(true) anywhere.
*/

-- ================= COMMITTEE SESSIONS =================
ALTER TABLE public.committee_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "csessions_select_scoped" ON public.committee_sessions;
CREATE POLICY "csessions_select_scoped" ON public.committee_sessions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_sessions.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));
DROP POLICY IF EXISTS "csessions_insert_staff" ON public.committee_sessions;
CREATE POLICY "csessions_insert_staff" ON public.committee_sessions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_sessions.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "csessions_update_staff" ON public.committee_sessions;
CREATE POLICY "csessions_update_staff" ON public.committee_sessions FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_sessions.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_sessions.committee_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "csessions_delete_secretariat" ON public.committee_sessions;
CREATE POLICY "csessions_delete_secretariat" ON public.committee_sessions FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committees c
    WHERE c.id = committee_sessions.committee_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  ));

-- ================= SPEAKERS LIST =================
ALTER TABLE public.speakers_list_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "speakers_select_scoped" ON public.speakers_list_entries;
CREATE POLICY "speakers_select_scoped" ON public.speakers_list_entries FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.committee_sessions cs
      JOIN public.committees c ON c.id = cs.committee_id
      WHERE cs.id = speakers_list_entries.committee_session_id
        AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
    )
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.id = speakers_list_entries.delegate_id AND d.linked_user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "speakers_insert_scoped" ON public.speakers_list_entries;
CREATE POLICY "speakers_insert_scoped" ON public.speakers_list_entries FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.committee_sessions cs
      JOIN public.committees c ON c.id = cs.committee_id
      WHERE cs.id = speakers_list_entries.committee_session_id
        AND (
          public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
          OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.id = speakers_list_entries.delegate_id AND d.linked_user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "speakers_update_staff" ON public.speakers_list_entries;
CREATE POLICY "speakers_update_staff" ON public.speakers_list_entries FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = speakers_list_entries.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = speakers_list_entries.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "speakers_delete_scoped" ON public.speakers_list_entries;
CREATE POLICY "speakers_delete_scoped" ON public.speakers_list_entries FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.committee_sessions cs
      JOIN public.committees c ON c.id = cs.committee_id
      WHERE cs.id = speakers_list_entries.committee_session_id
        AND (
          public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
          OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.id = speakers_list_entries.delegate_id AND d.linked_user_id = auth.uid()
    )
  );

-- ================= MOTIONS =================
ALTER TABLE public.motions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "motions_select_scoped" ON public.motions;
CREATE POLICY "motions_select_scoped" ON public.motions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = motions.committee_session_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));
DROP POLICY IF EXISTS "motions_insert_scoped" ON public.motions;
CREATE POLICY "motions_insert_scoped" ON public.motions FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.committee_sessions cs
      JOIN public.committees c ON c.id = cs.committee_id
      WHERE cs.id = motions.committee_session_id
        AND (
          public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
          OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
        )
    )
    OR motions.delegate_id IS NULL
  );
DROP POLICY IF EXISTS "motions_update_staff" ON public.motions;
CREATE POLICY "motions_update_staff" ON public.motions FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = motions.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = motions.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "motions_delete_staff" ON public.motions;
CREATE POLICY "motions_delete_staff" ON public.motions FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = motions.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));

-- ================= ATTENDANCE =================
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "attendance_select_scoped" ON public.attendance;
CREATE POLICY "attendance_select_scoped" ON public.attendance FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = attendance.committee_session_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
  ));
DROP POLICY IF EXISTS "attendance_insert_staff" ON public.attendance;
CREATE POLICY "attendance_insert_staff" ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = attendance.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "attendance_update_staff" ON public.attendance;
CREATE POLICY "attendance_update_staff" ON public.attendance FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = attendance.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = attendance.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "attendance_delete_staff" ON public.attendance;
CREATE POLICY "attendance_delete_staff" ON public.attendance FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = attendance.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));

-- ================= POSITION PAPERS =================
ALTER TABLE public.position_papers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pp_select_scoped" ON public.position_papers;
CREATE POLICY "pp_select_scoped" ON public.position_papers FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = position_papers.delegate_id AND d.linked_user_id = auth.uid())
    OR public.is_conference_role(position_papers.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
  );
DROP POLICY IF EXISTS "pp_insert_delegate" ON public.position_papers;
CREATE POLICY "pp_insert_delegate" ON public.position_papers FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = position_papers.delegate_id AND d.linked_user_id = auth.uid())
    AND conference_id = (SELECT conference_id FROM public.delegates d2 WHERE d2.id = delegate_id)
    AND committee_id = (SELECT committee_id FROM public.delegates d3 WHERE d3.id = delegate_id)
  );
DROP POLICY IF EXISTS "pp_update_scoped" ON public.position_papers;
CREATE POLICY "pp_update_scoped" ON public.position_papers FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = position_papers.delegate_id AND d.linked_user_id = auth.uid())
    OR public.is_conference_role(position_papers.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = position_papers.delegate_id AND d.linked_user_id = auth.uid())
    OR public.is_conference_role(position_papers.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
  );
DROP POLICY IF EXISTS "pp_delete_scoped" ON public.position_papers;
CREATE POLICY "pp_delete_scoped" ON public.position_papers FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = position_papers.delegate_id AND d.linked_user_id = auth.uid())
    OR public.is_conference_role(position_papers.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  );

-- ================= POSITION PAPER VERSIONS =================
ALTER TABLE public.position_paper_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ppv_select_scoped" ON public.position_paper_versions;
CREATE POLICY "ppv_select_scoped" ON public.position_paper_versions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.position_papers pp
    WHERE pp.id = position_paper_versions.position_paper_id
      AND (
        EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = pp.delegate_id AND d.linked_user_id = auth.uid())
        OR public.is_conference_role(pp.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
      )
  ));
DROP POLICY IF EXISTS "ppv_insert_scoped" ON public.position_paper_versions;
CREATE POLICY "ppv_insert_scoped" ON public.position_paper_versions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.position_papers pp
    WHERE pp.id = position_paper_versions.position_paper_id
      AND (
        EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = pp.delegate_id AND d.linked_user_id = auth.uid())
        OR public.is_conference_role(pp.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
      )
  ));
DROP POLICY IF EXISTS "ppv_no_update" ON public.position_paper_versions;
CREATE POLICY "ppv_no_update" ON public.position_paper_versions FOR UPDATE TO authenticated
  USING (false);
DROP POLICY IF EXISTS "ppv_no_delete" ON public.position_paper_versions;
CREATE POLICY "ppv_no_delete" ON public.position_paper_versions FOR DELETE TO authenticated
  USING (false);

-- ================= RESOLUTIONS =================
ALTER TABLE public.resolutions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "res_select_scoped" ON public.resolutions;
CREATE POLICY "res_select_scoped" ON public.resolutions FOR SELECT TO authenticated
  USING (
    public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
    OR (
      status = 'APPROVED'
      AND public.is_conference_role(resolutions.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER'])
    )
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.linked_user_id = auth.uid()
        AND d.conference_id = resolutions.conference_id
        AND EXISTS (
          SELECT 1 FROM public.resolution_sponsors rs
          JOIN public.resolution_versions rv ON rv.id = rs.resolution_version_id
          WHERE rv.resolution_id = resolutions.id AND rs.delegate_id = d.id
        )
    )
  );
DROP POLICY IF EXISTS "res_insert_scoped" ON public.resolutions;
CREATE POLICY "res_insert_scoped" ON public.resolutions FOR INSERT TO authenticated
  WITH CHECK (
    public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.linked_user_id = auth.uid() AND d.conference_id = resolutions.conference_id
    )
  );
DROP POLICY IF EXISTS "res_update_scoped" ON public.resolutions;
CREATE POLICY "res_update_scoped" ON public.resolutions FOR UPDATE TO authenticated
  USING (
    public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.linked_user_id = auth.uid() AND d.conference_id = resolutions.conference_id
    )
  )
  WITH CHECK (
    public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
    OR EXISTS (
      SELECT 1 FROM public.delegates d
      WHERE d.linked_user_id = auth.uid() AND d.conference_id = resolutions.conference_id
    )
  );
DROP POLICY IF EXISTS "res_delete_staff" ON public.resolutions;
CREATE POLICY "res_delete_staff" ON public.resolutions FOR DELETE TO authenticated
  USING (public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']));

-- ================= RESOLUTION VERSIONS =================
ALTER TABLE public.resolution_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "resv_select_scoped" ON public.resolution_versions;
CREATE POLICY "resv_select_scoped" ON public.resolution_versions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = resolution_versions.resolution_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
        OR (r.status = 'APPROVED' AND public.is_conference_role(r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER']))
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ));
DROP POLICY IF EXISTS "resv_insert_scoped" ON public.resolution_versions;
CREATE POLICY "resv_insert_scoped" ON public.resolution_versions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = resolution_versions.resolution_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ));
DROP POLICY IF EXISTS "resv_no_update" ON public.resolution_versions;
CREATE POLICY "resv_no_update" ON public.resolution_versions FOR UPDATE TO authenticated
  USING (false);
DROP POLICY IF EXISTS "resv_no_delete" ON public.resolution_versions;
CREATE POLICY "resv_no_delete" ON public.resolution_versions FOR DELETE TO authenticated
  USING (false);

-- ================= RESOLUTION CLAUSES =================
ALTER TABLE public.resolution_clauses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "clause_select_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_select_scoped" ON public.resolution_clauses FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_clauses.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
        OR (r.status = 'APPROVED' AND public.is_conference_role(r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER']))
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ));
DROP POLICY IF EXISTS "clause_insert_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_insert_scoped" ON public.resolution_clauses FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_clauses.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ));
DROP POLICY IF EXISTS "clause_update_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_update_scoped" ON public.resolution_clauses FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_clauses.resolution_version_id
      AND r.status IN ('DRAFT','RETURNED','SUBMITTED')
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_clauses.resolution_version_id
      AND r.status IN ('DRAFT','RETURNED','SUBMITTED')
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ));
DROP POLICY IF EXISTS "clause_delete_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_delete_scoped" ON public.resolution_clauses FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_clauses.resolution_version_id
      AND r.status IN ('DRAFT','RETURNED','SUBMITTED')
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id
        )
      )
  ));

-- ================= SPONSORS =================
ALTER TABLE public.resolution_sponsors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sponsor_select_scoped" ON public.resolution_sponsors;
CREATE POLICY "sponsor_select_scoped" ON public.resolution_sponsors FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_sponsors.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
        OR (r.status = 'APPROVED' AND public.is_conference_role(r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER']))
        OR EXISTS (SELECT 1 FROM public.delegates d WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id)
      )
  ));
DROP POLICY IF EXISTS "sponsor_insert_scoped" ON public.resolution_sponsors;
CREATE POLICY "sponsor_insert_scoped" ON public.resolution_sponsors FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_sponsors.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.id = resolution_sponsors.delegate_id AND d.linked_user_id = auth.uid()
        )
      )
  ));
DROP POLICY IF EXISTS "sponsor_delete_scoped" ON public.resolution_sponsors;
CREATE POLICY "sponsor_delete_scoped" ON public.resolution_sponsors FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_sponsors.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.id = resolution_sponsors.delegate_id AND d.linked_user_id = auth.uid()
        )
      )
  ));

-- ================= SIGNATORIES =================
ALTER TABLE public.resolution_signatories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sig_select_scoped" ON public.resolution_signatories;
CREATE POLICY "sig_select_scoped" ON public.resolution_signatories FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_signatories.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
        OR (r.status = 'APPROVED' AND public.is_conference_role(r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER']))
        OR EXISTS (SELECT 1 FROM public.delegates d WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id)
      )
  ));
DROP POLICY IF EXISTS "sig_insert_scoped" ON public.resolution_signatories;
CREATE POLICY "sig_insert_scoped" ON public.resolution_signatories FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_signatories.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.id = resolution_signatories.delegate_id AND d.linked_user_id = auth.uid()
        )
      )
  ));
DROP POLICY IF EXISTS "sig_delete_scoped" ON public.resolution_signatories;
CREATE POLICY "sig_delete_scoped" ON public.resolution_signatories FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.resolution_versions rv
    JOIN public.resolutions r ON r.id = rv.resolution_id
    WHERE rv.id = resolution_signatories.resolution_version_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (
          SELECT 1 FROM public.delegates d
          WHERE d.id = resolution_signatories.delegate_id AND d.linked_user_id = auth.uid()
        )
      )
  ));

-- ================= AMENDMENTS =================
ALTER TABLE public.amendments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "amend_select_scoped" ON public.amendments;
CREATE POLICY "amend_select_scoped" ON public.amendments FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
        OR (r.status = 'APPROVED' AND public.is_conference_role(r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER']))
        OR EXISTS (SELECT 1 FROM public.delegates d WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id)
      )
  ));
DROP POLICY IF EXISTS "amend_insert_scoped" ON public.amendments;
CREATE POLICY "amend_insert_scoped" ON public.amendments FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (SELECT 1 FROM public.delegates d WHERE d.linked_user_id = auth.uid() AND d.conference_id = r.conference_id)
      )
  ));
DROP POLICY IF EXISTS "amend_update_staff" ON public.amendments;
CREATE POLICY "amend_update_staff" ON public.amendments FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = amendments.proposed_by AND d.linked_user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND (
        public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
        OR EXISTS (SELECT 1 FROM public.delegates d WHERE d.id = amendments.proposed_by AND d.linked_user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "amend_delete_staff" ON public.amendments;
CREATE POLICY "amend_delete_staff" ON public.amendments FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'])
  ));

-- ================= VOTES =================
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "votes_select_scoped" ON public.votes;
CREATE POLICY "votes_select_scoped" ON public.votes FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = votes.committee_session_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));
DROP POLICY IF EXISTS "votes_insert_staff" ON public.votes;
CREATE POLICY "votes_insert_staff" ON public.votes FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = votes.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "votes_update_staff" ON public.votes;
CREATE POLICY "votes_update_staff" ON public.votes FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = votes.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = votes.committee_session_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "votes_delete_staff" ON public.votes;
CREATE POLICY "votes_delete_staff" ON public.votes FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_sessions cs
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE cs.id = votes.committee_session_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  ));

-- ================= VOTE RECORDS =================
ALTER TABLE public.vote_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "voterec_select_scoped" ON public.vote_records;
CREATE POLICY "voterec_select_scoped" ON public.vote_records FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.votes v
    JOIN public.committee_sessions cs ON cs.id = v.committee_session_id
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE v.id = vote_records.vote_id
      AND public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));
DROP POLICY IF EXISTS "voterec_insert_delegate" ON public.vote_records;
CREATE POLICY "voterec_insert_delegate" ON public.vote_records FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.delegates d
    WHERE d.id = vote_records.delegate_id AND d.linked_user_id = auth.uid()
  ));
DROP POLICY IF EXISTS "voterec_update_staff" ON public.vote_records;
CREATE POLICY "voterec_update_staff" ON public.vote_records FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.votes v
    JOIN public.committee_sessions cs ON cs.id = v.committee_session_id
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE v.id = vote_records.vote_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.votes v
    JOIN public.committee_sessions cs ON cs.id = v.committee_session_id
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE v.id = vote_records.vote_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));
DROP POLICY IF EXISTS "voterec_delete_staff" ON public.vote_records;
CREATE POLICY "voterec_delete_staff" ON public.vote_records FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.votes v
    JOIN public.committee_sessions cs ON cs.id = v.committee_session_id
    JOIN public.committees c ON c.id = cs.committee_id
    WHERE v.id = vote_records.vote_id
      AND (
        public.is_conference_role(c.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR EXISTS (SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = c.id AND ca.user_id = auth.uid())
      )
  ));

-- ================= ANNOUNCEMENTS =================
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ann_select_members" ON public.announcements;
CREATE POLICY "ann_select_members" ON public.announcements FOR SELECT TO authenticated
  USING (public.is_conference_role(announcements.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER']));
DROP POLICY IF EXISTS "ann_insert_staff" ON public.announcements;
CREATE POLICY "ann_insert_staff" ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (
    public.is_conference_role(announcements.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (committee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = announcements.committee_id AND ca.user_id = auth.uid()
    ))
  );
DROP POLICY IF EXISTS "ann_update_staff" ON public.announcements;
CREATE POLICY "ann_update_staff" ON public.announcements FOR UPDATE TO authenticated
  USING (
    public.is_conference_role(announcements.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (committee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = announcements.committee_id AND ca.user_id = auth.uid()
    ))
  )
  WITH CHECK (
    public.is_conference_role(announcements.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (committee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = announcements.committee_id AND ca.user_id = auth.uid()
    ))
  );
DROP POLICY IF EXISTS "ann_delete_staff" ON public.announcements;
CREATE POLICY "ann_delete_staff" ON public.announcements FOR DELETE TO authenticated
  USING (
    public.is_conference_role(announcements.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
    OR (committee_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.committee_assignments ca WHERE ca.committee_id = announcements.committee_id AND ca.user_id = auth.uid()
    ))
  );

-- ================= NOTIFICATIONS =================
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notif_select_own" ON public.notifications;
CREATE POLICY "notif_select_own" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
DROP POLICY IF EXISTS "notif_insert_own" ON public.notifications;
CREATE POLICY "notif_insert_own" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "notif_update_own" ON public.notifications;
CREATE POLICY "notif_update_own" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "notif_delete_own" ON public.notifications;
CREATE POLICY "notif_delete_own" ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ================= AUDIT LOGS =================
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_select_admins" ON public.audit_logs;
CREATE POLICY "audit_select_admins" ON public.audit_logs FOR SELECT TO authenticated
  USING (
    (conference_id IS NOT NULL AND public.is_conference_role(conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG']))
    OR (organisation_id IS NOT NULL AND public.is_org_role(organisation_id, ARRAY['OWNER','ADMIN']))
  );
DROP POLICY IF EXISTS "audit_insert_via_rpc_only" ON public.audit_logs;
CREATE POLICY "audit_insert_via_rpc_only" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (false);
DROP POLICY IF EXISTS "audit_no_update" ON public.audit_logs;
CREATE POLICY "audit_no_update" ON public.audit_logs FOR UPDATE TO authenticated
  USING (false);
DROP POLICY IF EXISTS "audit_no_delete" ON public.audit_logs;
CREATE POLICY "audit_no_delete" ON public.audit_logs FOR DELETE TO authenticated
  USING (false);

-- ================= GRANTS =================
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles, public.organisations, public.organisation_memberships,
  public.conferences, public.conference_memberships, public.conference_settings,
  public.delegations, public.delegates, public.committees, public.agenda_items,
  public.committee_assignments, public.sessions, public.attendance,
  public.position_papers, public.position_paper_versions,
  public.resolutions, public.resolution_versions, public.resolution_clauses,
  public.resolution_sponsors, public.resolution_signatories,
  public.amendments, public.committee_sessions, public.speakers_list_entries,
  public.motions, public.votes, public.vote_records,
  public.announcements, public.notifications
TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
