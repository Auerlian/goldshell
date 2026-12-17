-- Fix: creating a group failed for every user.
-- The app saves rows with INSERT ... ON CONFLICT DO NOTHING; Postgres then also checks the new row against the
-- SELECT policy. "members read" only allowed rows of groups you're already in, and you aren't in the group until
-- this very row exists, so the creator's own membership was always rejected (groups were left with 0 members).
-- People may always see their own membership rows.
drop policy "members: members read" on public.group_members;
create policy "members: members read" on public.group_members for select using (
  user_id = auth.uid() or public.was_group_member(group_id)
);
