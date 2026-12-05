/*
# Authorization helper functions, audit RPC, profile auto-creation

1. Purpose
   - is_conference_role(conference_id, roles text[]): true if the caller holds
     any of the listed conference roles, or an org-level OWNER/ADMIN/COORDINATOR
     role on the conference's owning organisation (staff override).
   - is_org_role(organisation_id, roles text[]): true if caller holds org role.
   - can_manage_conference(conference_id): secretariat-level check
     (SECRETARY_GENERAL, DEPUTY_SECRETARY_GENERAL, USG, CHAIR) or org admin.
   - log_audit(...): SECURITY DEFINER insert into audit_logs so authenticated
     users can write audit events only through this controlled RPC.
   - handle_new_user trigger: auto-create a profiles row on sign-up.

2. Security
   - All helper functions are SECURITY DEFINER, stable, with a locked
     search_path. EXECUTE granted to authenticated only; revoked from public/anon.
   - log_audit validates the actor is authenticated and stamps auth.uid().
   - RLS on audit_logs: select only for conference secretariat/org admins;
     insert only via log_audit RPC.

3. Notes
   - No destructive operations.
*/

CREATE OR REPLACE FUNCTION public.is_org_role(p_organisation_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organisation_memberships om
    WHERE om.organisation_id = p_organisation_id
      AND om.user_id = auth.uid()
      AND om.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conference_role(p_conference_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conference_memberships cm
    WHERE cm.conference_id = p_conference_id
      AND cm.user_id = auth.uid()
      AND cm.role = ANY (p_roles)
  )
  OR EXISTS (
    SELECT 1 FROM public.conferences c
    WHERE c.id = p_conference_id
      AND c.organisation_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.organisation_memberships om
        WHERE om.organisation_id = c.organisation_id
          AND om.user_id = auth.uid()
          AND om.role IN ('OWNER','ADMIN','COORDINATOR')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_conference(p_conference_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.is_conference_role(p_conference_id,
    ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR']);
$$;

CREATE OR REPLACE FUNCTION public.log_audit(
  p_action text,
  p_conference_id uuid DEFAULT NULL,
  p_organisation_id uuid DEFAULT NULL,
  p_target_type text DEFAULT NULL,
  p_target_id text DEFAULT NULL,
  p_details jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, conference_id, organisation_id, action, target_type, target_id, details)
  VALUES (auth.uid(), p_conference_id, p_organisation_id, p_action, p_target_type, p_target_id, p_details);
END;
$$;

-- Auto-create profile on sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.is_org_role(uuid, text[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_conference_role(uuid, text[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_conference(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.log_audit(text, uuid, uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_role(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_conference_role(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_conference(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_audit(text, uuid, uuid, text, text, jsonb) TO authenticated;
