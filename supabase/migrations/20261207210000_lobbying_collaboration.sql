-- Extra lobbying metadata and amendment ownership hardening.
ALTER TABLE public.delegates ADD COLUMN IF NOT EXISTS country_flag text;

-- proposed_by is a profile/user id (FK to profiles), not a delegates.id.
DROP POLICY IF EXISTS "amend_insert_scoped" ON public.amendments;
CREATE POLICY "amend_insert_scoped" ON public.amendments FOR INSERT TO authenticated
WITH CHECK (
  proposed_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
  )
  OR proposed_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.resolutions r
    JOIN public.delegates d ON d.conference_id = r.conference_id
    WHERE r.id = amendments.resolution_id
      AND d.linked_user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "amend_update_staff" ON public.amendments;
CREATE POLICY "amend_update_staff" ON public.amendments FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
  )
  OR (proposed_by = auth.uid() AND status = 'PENDING')
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
  )
  OR (proposed_by = auth.uid() AND status = 'WITHDRAWN')
);

-- A conference delegate may edit only the resolution they submitted.
DROP POLICY IF EXISTS "res_update_scoped" ON public.resolutions;
CREATE POLICY "res_update_scoped" ON public.resolutions FOR UPDATE TO authenticated
USING (
  (
    public.is_conference_role(resolutions.conference_id, ARRAY[
      'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
    ])
    OR EXISTS (
      SELECT 1 FROM public.committees co
      JOIN public.committee_assignments ca ON ca.committee_id = co.id
      WHERE co.conference_id = resolutions.conference_id AND ca.user_id = auth.uid()
    )
  )
  OR (submitted_by = auth.uid() AND public.is_conference_role(
    resolutions.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
  ))
)
WITH CHECK (
  (
    public.is_conference_role(resolutions.conference_id, ARRAY[
      'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
    ])
    OR EXISTS (
      SELECT 1 FROM public.committees co
      JOIN public.committee_assignments ca ON ca.committee_id = co.id
      WHERE co.conference_id = resolutions.conference_id AND ca.user_id = auth.uid()
    )
  )
  OR (submitted_by = auth.uid() AND public.is_conference_role(
    resolutions.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
  ))
);

-- Enable database change broadcasts used by the live lobbying panels.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'amendments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.amendments;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'resolution_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.resolution_comments;
  END IF;
END $$;

-- Apply the same ownership rule to immutable version creation and clause rows:
-- browsing a draft does not grant permission to change its content.
DROP POLICY IF EXISTS "resv_insert_scoped" ON public.resolution_versions;
CREATE POLICY "resv_insert_scoped" ON public.resolution_versions FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.resolutions r
  WHERE r.id = resolution_versions.resolution_id
    AND (
      public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
      OR EXISTS (
        SELECT 1 FROM public.committees co
        JOIN public.committee_assignments ca ON ca.committee_id = co.id
        WHERE co.conference_id = r.conference_id AND ca.user_id = auth.uid()
      )
      OR (r.submitted_by = auth.uid() AND public.is_conference_role(
        r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
      ))
    )
));

DROP POLICY IF EXISTS "clause_insert_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_insert_scoped" ON public.resolution_clauses FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.resolution_versions rv
  JOIN public.resolutions r ON r.id = rv.resolution_id
  WHERE rv.id = resolution_clauses.resolution_version_id
    AND (
      public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
      OR EXISTS (
        SELECT 1 FROM public.committees co
        JOIN public.committee_assignments ca ON ca.committee_id = co.id
        WHERE co.conference_id = r.conference_id AND ca.user_id = auth.uid()
      )
      OR (r.submitted_by = auth.uid() AND public.is_conference_role(
        r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
      ))
    )
));

DROP POLICY IF EXISTS "clause_update_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_update_scoped" ON public.resolution_clauses FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.resolution_versions rv
  JOIN public.resolutions r ON r.id = rv.resolution_id
  WHERE rv.id = resolution_clauses.resolution_version_id
    AND r.status IN ('DRAFT','RETURNED','SUBMITTED')
    AND (
      public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
      OR EXISTS (
        SELECT 1 FROM public.committees co
        JOIN public.committee_assignments ca ON ca.committee_id = co.id
        WHERE co.conference_id = r.conference_id AND ca.user_id = auth.uid()
      )
      OR (r.submitted_by = auth.uid() AND public.is_conference_role(
        r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
      ))
    )
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.resolution_versions rv
  JOIN public.resolutions r ON r.id = rv.resolution_id
  WHERE rv.id = resolution_clauses.resolution_version_id
    AND r.status IN ('DRAFT','RETURNED','SUBMITTED')
    AND (
      public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
      OR EXISTS (
        SELECT 1 FROM public.committees co
        JOIN public.committee_assignments ca ON ca.committee_id = co.id
        WHERE co.conference_id = r.conference_id AND ca.user_id = auth.uid()
      )
      OR (r.submitted_by = auth.uid() AND public.is_conference_role(
        r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
      ))
    )
));

DROP POLICY IF EXISTS "clause_delete_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_delete_scoped" ON public.resolution_clauses FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.resolution_versions rv
  JOIN public.resolutions r ON r.id = rv.resolution_id
  WHERE rv.id = resolution_clauses.resolution_version_id
    AND r.status IN ('DRAFT','RETURNED','SUBMITTED')
    AND (
      public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
      OR EXISTS (
        SELECT 1 FROM public.committees co
        JOIN public.committee_assignments ca ON ca.committee_id = co.id
        WHERE co.conference_id = r.conference_id AND ca.user_id = auth.uid()
      )
      OR (r.submitted_by = auth.uid() AND public.is_conference_role(
        r.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE']
      ))
    )
));
