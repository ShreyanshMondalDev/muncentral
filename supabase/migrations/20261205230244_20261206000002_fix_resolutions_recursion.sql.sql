/*
# Break RLS recursion on resolutions; sponsor-check helper

1. Problem
   The SELECT policy on resolutions queried resolution_sponsors, whose own
   policy joins resolutions — Postgres detected infinite recursion (42P17)
   when selecting resolutions.

2. Fix
   - New SECURITY DEFINER function is_resolution_sponsor(p_resolution_id):
     returns true if the caller's linked delegate is a sponsor of any version
     of the resolution. SECURITY DEFINER bypasses RLS on the sponsor table,
     breaking the cycle. It touches only resolution_sponsors,
     resolution_versions, and delegates (none of whose policies reference
     resolutions), so no new recursion is possible.
   - Replace the "res_select_scoped" policy on resolutions to call this
     function instead of querying resolution_sponsors inline.

3. Security
   - Function locked search_path, stable; revoked from public/anon, granted
     to authenticated. Only the resolution id is checked; no other access
     widening.
*/

CREATE OR REPLACE FUNCTION public.is_resolution_sponsor(p_resolution_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.resolution_sponsors rs
    JOIN public.resolution_versions rv ON rv.id = rs.resolution_version_id
    JOIN public.delegates d ON d.id = rs.delegate_id
    WHERE rv.resolution_id = p_resolution_id
      AND d.linked_user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_resolution_sponsor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_resolution_sponsor(uuid) TO authenticated;

DROP POLICY IF EXISTS "res_select_scoped" ON public.resolutions;
CREATE POLICY "res_select_scoped" ON public.resolutions FOR SELECT TO authenticated
  USING (
    public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR'])
    OR (
      status = 'APPROVED'
      AND public.is_conference_role(resolutions.conference_id, ARRAY['HEAD_DELEGATE','DELEGATE','OBSERVER'])
    )
    OR public.is_resolution_sponsor(resolutions.id)
  );
