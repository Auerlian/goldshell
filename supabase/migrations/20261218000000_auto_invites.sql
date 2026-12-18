-- Invites are created by the database whenever an admin adds a member with an email address,
-- so an invite can't be lost if the app is closed or offline at that moment (one real member was
-- added with an email but never received an invite). Also backfills any such member.
create or replace function public.auto_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is null and new.email is not null and new.status = 'active' then
    insert into group_invites (group_id, member_id, email, invited_by)
    select new.group_id, new.id, lower(new.email), auth.uid()
    where not exists (select 1 from group_invites i where i.group_id = new.group_id and lower(i.email) = lower(new.email) and i.status = 'pending');
  end if;
  return new;
end $$;
create trigger group_members_auto_invite after insert on public.group_members
  for each row execute function public.auto_invite();

insert into group_invites (group_id, member_id, email, invited_by)
select m.group_id, m.id, lower(m.email), g.created_by
from group_members m join groups g on g.id = m.group_id
where m.user_id is null and m.email is not null and m.status = 'active'
  and not exists (select 1 from group_invites i where i.member_id = m.id);
