/*
# find_profile_id_by_email RPC

1. Purpose
   Allows organisation and conference admins to look up whether a user with a
   given email already has a MUN Central account, returning only the profile
   id (never the email or any other personal data) so they can add that user
   as a member. Profiles do not store emails (emails live in auth.users), so
   this SECURITY DEFINER function queries auth.users directly and returns
   just the uuid.

2. Security
   - SECURITY DEFINER, locked search_path, stable.
   - Returns at most a uuid; no PII leakage.
   - Granted to authenticated only; revoked from public/anon.
   - Requires the caller to hold a role in at least one organisation or
     conference, preventing trivially scraping whether emails are registered.
*/

CREATE OR REPLACE FUNCTION public.find_profile_id_by_email(p_email text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE lower(u.email) = lower(p_email)
    AND (
      EXISTS (SELECT 1 FROM public.organisation_memberships om WHERE om.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.conference_memberships cm WHERE cm.user_id = auth.uid())
    )
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.find_profile_id_by_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_profile_id_by_email(text) TO authenticated;
