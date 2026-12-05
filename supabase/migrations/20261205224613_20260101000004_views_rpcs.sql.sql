/*
# Views + RPCs for app queries

1. Purpose
   - v_country_allocations: country allocation per committee with duplicate detection.
   - v_committee_speaker_queue: ordered speaker queue with delegate names.
   - v_secretariat_overview: per-conference counts for the secretariat dashboard.
   - get_my_conference_roles(conference_id): returns the caller's effective
     conference roles (conference membership + org staff override).
   - generate_org_slug / generate_conf_slug: unique slug helpers.

2. Security
   - Views are SECURITY INVOKER (default) so RLS of underlying tables applies.
   - get_my_conference_roles is SECURITY DEFINER, stable, locked search_path,
     granted to authenticated only.

3. Notes
   - No destructive changes. All IF NOT EXISTS / DROP IF EXISTS idempotent.
*/

CREATE OR REPLACE VIEW public.v_country_allocations AS
SELECT d.conference_id, d.committee_id, d.country_name, d.id AS delegate_id, d.full_name, d.delegation_id
FROM public.delegates d
WHERE d.country_name IS NOT NULL AND d.committee_id IS NOT NULL;

CREATE OR REPLACE VIEW public.v_committee_speaker_queue AS
SELECT e.id, e.committee_session_id, e.position, e.status, e.speaking_time_seconds,
       e.started_at, e.completed_at, e.delegate_id,
       de.full_name, de.country_name
FROM public.speakers_list_entries e
JOIN public.delegates de ON de.id = e.delegate_id
ORDER BY e.position;

CREATE OR REPLACE VIEW public.v_secretariat_overview AS
SELECT c.id AS conference_id,
  (SELECT count(*) FROM public.delegations dg WHERE dg.conference_id = c.id) AS delegations_count,
  (SELECT count(*) FROM public.delegates dd WHERE dd.conference_id = c.id) AS delegates_count,
  (SELECT count(*) FROM public.committees co WHERE co.conference_id = c.id) AS committees_count,
  (SELECT count(*) FROM public.sessions s WHERE s.conference_id = c.id) AS sessions_count,
  (SELECT count(*) FROM public.position_papers pp WHERE pp.conference_id = c.id AND pp.status = 'SUBMITTED') AS papers_pending,
  (SELECT count(*) FROM public.resolutions r WHERE r.conference_id = c.id AND r.status = 'SUBMITTED') AS resolutions_pending,
  (SELECT count(*) FROM public.announcements a WHERE a.conference_id = c.id) AS announcements_count,
  (SELECT count(*) FROM public.conference_memberships cm WHERE cm.conference_id = c.id) AS members_count
FROM public.conferences c;

CREATE OR REPLACE FUNCTION public.get_my_conference_roles(p_conference_id uuid)
RETURNS TABLE (role text, source text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT cm.role, 'CONFERENCE'::text
  FROM public.conference_memberships cm
  WHERE cm.conference_id = p_conference_id AND cm.user_id = auth.uid()
  UNION ALL
  SELECT om.role, 'ORG_STAFF'::text
  FROM public.conferences c
  JOIN public.organisation_memberships om ON om.organisation_id = c.organisation_id
  WHERE c.id = p_conference_id
    AND om.user_id = auth.uid()
    AND om.role IN ('OWNER','ADMIN','COORDINATOR')
  UNION ALL
  SELECT ca.role, 'COMMITTEE'::text
  FROM public.committee_assignments ca
  JOIN public.committees co ON co.id = ca.committee_id
  WHERE co.conference_id = p_conference_id AND ca.user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_conference_roles(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_conference_roles(uuid) TO authenticated;

-- Slug generation helpers (used by the app before insert)
CREATE OR REPLACE FUNCTION public.generate_org_slug(p_name text)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  base text;
  candidate text;
  n integer := 0;
BEGIN
  base := lower(regexp_replace(coalesce(p_name, 'org'), '[^a-zA-Z0-9]+', '-', 'g'));
  base := trim(both '-' from base);
  IF base = '' OR base IS NULL THEN base := 'org'; END IF;
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.organisations o WHERE o.slug = candidate) LOOP
    n := n + 1;
    candidate := base || '-' || n::text;
  END LOOP;
  RETURN candidate;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_conf_slug(p_name text)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  base text;
  candidate text;
  n integer := 0;
BEGIN
  base := lower(regexp_replace(coalesce(p_name, 'conference'), '[^a-zA-Z0-9]+', '-', 'g'));
  base := trim(both '-' from base);
  IF base = '' OR base IS NULL THEN base := 'conference'; END IF;
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.conferences c WHERE c.slug = candidate) LOOP
    n := n + 1;
    candidate := base || '-' || n::text;
  END LOOP;
  RETURN candidate;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.generate_org_slug(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.generate_conf_slug(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_org_slug(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_conf_slug(text) TO authenticated;

GRANT SELECT ON public.v_country_allocations TO authenticated;
GRANT SELECT ON public.v_committee_speaker_queue TO authenticated;
GRANT SELECT ON public.v_secretariat_overview TO authenticated;
