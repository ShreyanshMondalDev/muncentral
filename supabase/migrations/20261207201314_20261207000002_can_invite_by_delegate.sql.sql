/*
# Add can_invite_delegates_by_delegate helper

1. Plain-English summary
   - Convenience wrapper for the invite-delegate edge function: answers
     "may the current caller invite THIS delegate?" in one call by looking
     up the delegate's conference and delegating to can_invite_delegates.

2. New Functions
   - `can_invite_delegates_by_delegate(p_delegate_id uuid)` returns boolean,
     SECURITY DEFINER, stable, locked search_path.

3. Security
   - EXECUTE revoked from PUBLIC and anon, granted to authenticated.
   - SECURITY DEFINER only bypasses RLS to read the delegate's conference
     id; the permission decision is made by can_invite_delegates, which
     checks the caller's own roles (NOT the delegate's), so a delegate
     cannot grant themselves invite rights.

4. Important notes
   - Idempotent CREATE OR REPLACE; no destructive operations.
*/

CREATE OR REPLACE FUNCTION public.can_invite_delegates_by_delegate(p_delegate_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.can_invite_delegates(
    (SELECT d.conference_id FROM public.delegates d WHERE d.id = p_delegate_id)
  );
$$;

REVOKE EXECUTE ON FUNCTION public.can_invite_delegates_by_delegate(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_invite_delegates_by_delegate(uuid) TO authenticated;
