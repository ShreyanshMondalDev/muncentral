/*
# record_vote_choice — chair-conducted roll call voting

1. Purpose
   During committee roll call, the chair records each delegate's vote
   (FOR / AGAINST / ABSTAIN) on an open vote. The direct-insert RLS policy on
   vote_records only allows delegates to record their own linked-account vote,
   so chairs need a controlled server-side path.

2. Function
   - record_vote_choice(p_vote_id uuid, p_delegate_id uuid, p_choice text):
     SECURITY DEFINER upsert into vote_records. Validates that the caller is
     a chair of the committee (committee_assignments) or secretariat/org staff
     (via is_conference_role), that the vote is OPEN and belongs to a committee
     session in the caller's conference, and that the delegate belongs to the
     same conference. Re-inserting for the same delegate updates their choice.

3. Security
   - Locked search_path, stable inputs validated before write.
   - Revoked from public/anon; granted to authenticated only.
   - Invalid choices are rejected by the vote_records check constraint as well.
*/

CREATE OR REPLACE FUNCTION public.record_vote_choice(
  p_vote_id uuid,
  p_delegate_id uuid,
  p_choice text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_conference_id uuid;
  v_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_choice NOT IN ('FOR', 'AGAINST', 'ABSTAIN') THEN
    RAISE EXCEPTION 'Invalid vote choice';
  END IF;

  SELECT c.conference_id, v.status INTO v_conference_id, v_status
  FROM public.votes v
  JOIN public.committee_sessions cs ON cs.id = v.committee_session_id
  JOIN public.committees c ON c.id = cs.committee_id
  WHERE v.id = p_vote_id;

  IF v_conference_id IS NULL THEN
    RAISE EXCEPTION 'Vote not found';
  END IF;

  IF v_status <> 'OPEN' THEN
    RAISE EXCEPTION 'This vote is closed';
  END IF;

  IF NOT public.is_conference_role(v_conference_id,
    ARRAY['SECRETARY_GENERAL','DEPUTY_SECRETARY_GENERAL','USG'])
  AND NOT EXISTS (
    SELECT 1 FROM public.committee_assignments ca
    JOIN public.committee_sessions cs2 ON cs2.committee_id = ca.committee_id
    WHERE ca.user_id = auth.uid()
      AND cs2.id = (SELECT committee_session_id FROM public.votes WHERE id = p_vote_id)
  ) THEN
    RAISE EXCEPTION 'Only chairs and secretariat can record roll call votes';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.delegates d
    WHERE d.id = p_delegate_id AND d.conference_id = v_conference_id
  ) THEN
    RAISE EXCEPTION 'Delegate is not part of this conference';
  END IF;

  INSERT INTO public.vote_records (vote_id, delegate_id, choice)
  VALUES (p_vote_id, p_delegate_id, p_choice)
  ON CONFLICT (vote_id, delegate_id) DO UPDATE SET choice = EXCLUDED.choice;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_vote_choice(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_vote_choice(uuid, uuid, text) TO authenticated;
