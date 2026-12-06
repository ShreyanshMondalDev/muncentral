/*
# cast_my_vote — delegate self-service voting

1. Purpose
   Lets a delegate cast their own vote (FOR / AGAINST / ABSTAIN) on an open
   vote from their own device during a committee session. Complements the
   chair roll-call RPC (record_vote_choice).

2. Function
   - cast_my_vote(p_vote_id uuid, p_choice text): SECURITY DEFINER upsert
     into vote_records. Validates:
       * caller is authenticated,
       * choice is one of FOR/AGAINST/ABSTAIN,
       * the vote exists and is OPEN,
       * the caller is linked to a delegate record in the vote's conference.
     Re-casting updates the delegate's choice while the vote is open.

3. Security
   - Locked search_path; revoked from public/anon; granted to authenticated.
   - A delegate can only ever affect their own vote record — the record is
     looked up from auth.uid(), never from caller-supplied identifiers.
*/

CREATE OR REPLACE FUNCTION public.cast_my_vote(p_vote_id uuid, p_choice text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_conference_id uuid;
  v_delegate_id uuid;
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

  SELECT d.id INTO v_delegate_id
  FROM public.delegates d
  WHERE d.linked_user_id = auth.uid() AND d.conference_id = v_conference_id
  LIMIT 1;

  IF v_delegate_id IS NULL THEN
    RAISE EXCEPTION 'You are not a delegate of this conference';
  END IF;

  INSERT INTO public.vote_records (vote_id, delegate_id, choice)
  VALUES (p_vote_id, v_delegate_id, p_choice)
  ON CONFLICT (vote_id, delegate_id) DO UPDATE SET choice = EXCLUDED.choice;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cast_my_vote(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_my_vote(uuid, text) TO authenticated;
