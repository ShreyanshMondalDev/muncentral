-- Collaboration features for resolution lobbying.
ALTER TABLE public.delegates ADD COLUMN IF NOT EXISTS country_flag text;

-- Delegates in a conference can browse draft resolutions during lobbying.
DROP POLICY IF EXISTS "res_select_scoped" ON public.resolutions;
CREATE POLICY "res_select_scoped" ON public.resolutions FOR SELECT TO authenticated
USING (
  public.is_conference_role(resolutions.conference_id, ARRAY[
    'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR',
    'RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'
  ])
);

DROP POLICY IF EXISTS "resv_select_scoped" ON public.resolution_versions;
CREATE POLICY "resv_select_scoped" ON public.resolution_versions FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.resolutions r
  WHERE r.id = resolution_versions.resolution_id
    AND public.is_conference_role(r.conference_id, ARRAY[
      'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR',
      'RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'
    ])
));

DROP POLICY IF EXISTS "clause_select_scoped" ON public.resolution_clauses;
CREATE POLICY "clause_select_scoped" ON public.resolution_clauses FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.resolution_versions rv
  JOIN public.resolutions r ON r.id = rv.resolution_id
  WHERE rv.id = resolution_clauses.resolution_version_id
    AND public.is_conference_role(r.conference_id, ARRAY[
      'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR',
      'RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'
    ])
));

-- Amendment.proposed_by references delegates.id, not auth.users.id.
DROP POLICY IF EXISTS "amend_insert_scoped" ON public.amendments;
CREATE POLICY "amend_insert_scoped" ON public.amendments FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.delegates d
    JOIN public.resolutions r ON r.id = amendments.resolution_id
    WHERE d.id = amendments.proposed_by
      AND d.linked_user_id = auth.uid()
      AND d.conference_id = r.conference_id
  )
  OR EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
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
  OR EXISTS (
    SELECT 1 FROM public.delegates d
    WHERE d.id = amendments.proposed_by AND d.linked_user_id = auth.uid()
      AND amendments.status = 'PENDING'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = amendments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR'
      ])
  )
  OR EXISTS (
    SELECT 1 FROM public.delegates d
    WHERE d.id = amendments.proposed_by AND d.linked_user_id = auth.uid()
      AND amendments.status = 'WITHDRAWN'
  )
);

-- The existing UI posts comments, but the base schema had no comments table.
CREATE TABLE IF NOT EXISTS public.resolution_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resolution_id uuid NOT NULL REFERENCES public.resolutions(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resolution_comments_resolution
  ON public.resolution_comments(resolution_id, created_at);

ALTER TABLE public.resolution_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "resolution_comments_select_conference" ON public.resolution_comments;
CREATE POLICY "resolution_comments_select_conference"
ON public.resolution_comments FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.resolutions r
  WHERE r.id = resolution_comments.resolution_id
    AND public.is_conference_role(r.conference_id, ARRAY[
      'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR',
      'RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'
    ])
));
DROP POLICY IF EXISTS "resolution_comments_insert_member" ON public.resolution_comments;
CREATE POLICY "resolution_comments_insert_member"
ON public.resolution_comments FOR INSERT TO authenticated
WITH CHECK (
  author_user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = resolution_comments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY[
        'SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR',
        'RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'
      ])
  )
);
