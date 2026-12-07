/*
# Resolution comments + delegate invites + lobbying visibility

1. Plain-English summary
   - Adds a commenting feature to resolutions: any conference member
     (delegates included) can read and post comments on a resolution they
     can see. This supports lobbying discussion on draft resolutions.
   - Adds delegate invites: the secretariat can trigger an emailed account
     invitation for a delegate who does not have an account yet. Each invite
     records the delegate, email, and status.
   - Widens resolution visibility for delegates during lobbying: delegates,
     head delegates, and observers can now read ALL resolutions in their
     conference (including drafts), not only approved ones.

2. New Tables
   - `resolution_comments`
     - `id` (uuid, primary key)
     - `resolution_id` (uuid, not null, references resolutions, cascade delete)
     - `author_user_id` (uuid, not null, defaults to the signed-in user, references profiles)
     - `body` (text, not null, max 2000 chars enforced by check)
     - `created_at` (timestamp)
   - `delegate_invites`
     - `id` (uuid, primary key)
     - `conference_id` (uuid, not null, references conferences, cascade delete)
     - `delegate_id` (uuid, not null, unique, references delegates, cascade delete)
     - `email` (text, not null)
     - `invited_by` (uuid, references profiles)
     - `status` (text: SENT or FAILED, default SENT)
     - `invited_at` (timestamp, default now)

3. Modified Tables
   - `resolutions`: SELECT policy widened (see below). No column changes.

4. New Functions
   - `can_invite_delegates(p_conference_id uuid)` returns boolean, SECURITY
     DEFINER: true when the caller is conference secretariat
     (Secretary-General / Deputy / USG) or an org OWNER/ADMIN/COORDINATOR of
     the conference's organisation. Used by the invite edge function.

5. Security
   - RLS enabled on both new tables with separate policies scoped to
     authenticated users and conference membership via is_conference_role.
   - resolution_comments: members read; members insert with author defaulting
     to auth.uid(); authors update/delete their own comments.
   - delegate_invites: readable and insertable only by secretariat /
     org admins. No UPDATE/DELETE policies (rows managed server-side).
   - Explicit grants to authenticated on both tables.
   - can_invite_delegates: EXECUTE revoked from PUBLIC and anon, granted to
     authenticated.
   - resolutions SELECT policy replaced: all conference roles can read every
     resolution in their conference (lobbying visibility); sponsor check kept
     as a fallback for linked delegates without a conference membership row.

6. Important notes
   - Idempotent: policy drops precede creates; tables use IF NOT EXISTS.
   - Function created BEFORE the policies that reference it (this retry
     fixes the ordering error from the first attempt).
   - No destructive operations; no transaction control statements.
*/

-- ============ invite permission helper (first: referenced by policies) ============
CREATE OR REPLACE FUNCTION public.can_invite_delegates(p_conference_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conferences c
    WHERE c.id = p_conference_id
      AND (
        public.is_conference_role(c.id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
        OR (
          c.organisation_id IS NOT NULL
          AND public.is_org_role(c.organisation_id, ARRAY['OWNER','ADMIN','COORDINATOR'])
        )
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.can_invite_delegates(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_invite_delegates(uuid) TO authenticated;

-- ============ resolution_comments ============
CREATE TABLE IF NOT EXISTS public.resolution_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resolution_id uuid NOT NULL REFERENCES public.resolutions(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_res_comments_resolution ON public.resolution_comments(resolution_id, created_at);

ALTER TABLE public.resolution_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rescomment_select_members" ON public.resolution_comments;
CREATE POLICY "rescomment_select_members" ON public.resolution_comments FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.resolutions r
    WHERE r.id = resolution_comments.resolution_id
      AND public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
  ));

DROP POLICY IF EXISTS "rescomment_insert_members" ON public.resolution_comments;
CREATE POLICY "rescomment_insert_members" ON public.resolution_comments FOR INSERT TO authenticated
  WITH CHECK (
    author_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.resolutions r
      WHERE r.id = resolution_comments.resolution_id
        AND public.is_conference_role(r.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
    )
  );

DROP POLICY IF EXISTS "rescomment_update_author" ON public.resolution_comments;
CREATE POLICY "rescomment_update_author" ON public.resolution_comments FOR UPDATE TO authenticated
  USING (author_user_id = auth.uid())
  WITH CHECK (author_user_id = auth.uid());

DROP POLICY IF EXISTS "rescomment_delete_author" ON public.resolution_comments;
CREATE POLICY "rescomment_delete_author" ON public.resolution_comments FOR DELETE TO authenticated
  USING (author_user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.resolution_comments TO authenticated;

-- ============ delegate_invites ============
CREATE TABLE IF NOT EXISTS public.delegate_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conference_id uuid NOT NULL REFERENCES public.conferences(id) ON DELETE CASCADE,
  delegate_id uuid NOT NULL UNIQUE REFERENCES public.delegates(id) ON DELETE CASCADE,
  email text NOT NULL,
  invited_by uuid REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'SENT' CHECK (status IN ('SENT','FAILED')),
  invited_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_delegate_invites_conf ON public.delegate_invites(conference_id);

ALTER TABLE public.delegate_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "delinvite_select_admins" ON public.delegate_invites;
CREATE POLICY "delinvite_select_admins" ON public.delegate_invites FOR SELECT TO authenticated
  USING (public.can_invite_delegates(delegate_invites.conference_id));

DROP POLICY IF EXISTS "delinvite_insert_admins" ON public.delegate_invites;
CREATE POLICY "delinvite_insert_admins" ON public.delegate_invites FOR INSERT TO authenticated
  WITH CHECK (public.can_invite_delegates(delegate_invites.conference_id));

GRANT SELECT, INSERT ON public.delegate_invites TO authenticated;

-- ============ lobbying visibility on resolutions ============
DROP POLICY IF EXISTS "res_select_scoped" ON public.resolutions;
CREATE POLICY "res_select_scoped" ON public.resolutions FOR SELECT TO authenticated
  USING (
    public.is_conference_role(resolutions.conference_id, ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG','CHAIR','VICE_CHAIR','RAPPORTEUR','HEAD_DELEGATE','DELEGATE','OBSERVER'])
    OR public.is_resolution_sponsor(resolutions.id)
  );
