-- Groups v2: real email invites (accept/decline), admins, private 1:1 chats, Shelly messages,
-- multi-payer splits with due dates, and editing/deleting debts after confirmation.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.groups add column kind text not null default 'group' check (kind in ('group', 'direct'));
alter table public.groups add column shelly_context boolean not null default false;  -- Shelly may read recent messages

alter table public.group_members add column role   text not null default 'member' check (role in ('admin', 'member'));
alter table public.group_members add column status text not null default 'active' check (status in ('active', 'left', 'removed'));
update public.group_members m set role = 'admin' from public.groups g where g.id = m.group_id and g.created_by = m.user_id;

alter table public.group_messages drop constraint group_messages_type_check;
alter table public.group_messages add constraint group_messages_type_check check (type in ('text', 'sys', 'expense', 'settle', 'shelly'));
alter table public.group_messages add column edited_at  timestamptz;
alter table public.group_messages add column deleted_at timestamptz;

-- ---------------------------------------------------------------------------
-- Membership helpers: only ACTIVE members count
-- ---------------------------------------------------------------------------
create or replace function public.is_group_member(gid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid() and status = 'active');
$$;
create or replace function public.my_member_id(gid text) returns text
language sql stable security definer set search_path = public as $$
  select id from group_members where group_id = gid and user_id = auth.uid() and status = 'active' limit 1;
$$;
create or replace function public.is_group_admin(gid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid() and status = 'active' and role = 'admin');
$$;
-- people who left can still see the group's history read-only (their balances may still be open)
create or replace function public.was_group_member(gid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Policies: settings and membership are admin-only
-- ---------------------------------------------------------------------------
drop policy "groups: members update" on public.groups;
create policy "groups: admins update" on public.groups for update using (public.is_group_admin(id)) with check (public.is_group_admin(id));
grant update (name, emoji, color, settle_day, shelly_context) on public.groups to authenticated;

drop policy "groups: members read" on public.groups;
create policy "groups: members read" on public.groups for select using (public.was_group_member(id) or created_by = auth.uid());
drop policy "members: members read" on public.group_members;
create policy "members: members read" on public.group_members for select using (public.was_group_member(group_id));
drop policy "messages: members read" on public.group_messages;
create policy "messages: members read" on public.group_messages for select using (public.was_group_member(group_id));

drop policy "members: add self as creator" on public.group_members;
create policy "members: add self as creator" on public.group_members for insert with check (
  user_id = auth.uid() and role = 'admin' and status = 'active'
  and exists (select 1 from groups g where g.id = group_id and g.created_by = auth.uid())
);
drop policy "members: add placeholder" on public.group_members;
create policy "members: admins add placeholder" on public.group_members for insert with check (
  user_id is null and role = 'member' and status = 'active' and public.is_group_admin(group_id)
);

-- ---------------------------------------------------------------------------
-- Email invites (the invitee accepts or declines; nobody joins automatically)
-- ---------------------------------------------------------------------------
drop function if exists public.claim_email_invites();

create table public.group_invites (
  id           uuid primary key default gen_random_uuid(),
  group_id     text not null references public.groups (id) on delete cascade,
  member_id    text not null references public.group_members (id) on delete cascade,  -- placeholder the invitee becomes
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  invited_by   uuid references auth.users (id) on delete set null,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz
);
create unique index group_invites_one_pending on public.group_invites (group_id, lower(email)) where status = 'pending';
create index group_invites_email on public.group_invites (lower(email)) where status = 'pending';
alter table public.group_invites enable row level security;
create policy "invites: admins and invitee read" on public.group_invites for select using (
  public.is_group_admin(group_id) or lower(email) = lower(auth.jwt() ->> 'email')
);
create policy "invites: admins create" on public.group_invites for insert with check (
  public.is_group_admin(group_id) and invited_by = auth.uid() and status = 'pending'
  and exists (select 1 from group_members m where m.id = member_id and m.group_id = group_invites.group_id and m.user_id is null)
);
revoke update, delete on public.group_invites from anon, authenticated;

create or replace function public.my_pending_invites()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'group_id', g.id, 'group_name', g.name, 'emoji', g.emoji, 'kind', g.kind,
    'invited_by', coalesce(nullif(p.display_name, ''), 'Goldshell'), 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb)
  from group_invites i join groups g on g.id = i.group_id left join profiles p on p.id = i.invited_by
  where i.status = 'pending' and lower(i.email) = lower(auth.jwt() ->> 'email') and auth.uid() is not null;
$$;

create or replace function public.respond_invite(invite_id uuid, accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare inv group_invites; mid text; me_email text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or me_email is null then raise exception 'not signed in'; end if;
  select * into inv from group_invites where id = invite_id for update;
  if not found or inv.status <> 'pending' or lower(inv.email) <> me_email then raise exception 'invite not found'; end if;
  update group_invites set status = case when accept then 'accepted' else 'declined' end, responded_at = now() where id = invite_id;
  if not accept then return null; end if;
  select id into mid from group_members where group_id = inv.group_id and user_id = auth.uid();
  if mid is not null then
    update group_members set status = 'active' where id = mid;
  else
    update group_members set user_id = auth.uid(), invited = false, email = me_email, status = 'active'
      where id = inv.member_id and user_id is null returning id into mid;
    if mid is null then
      insert into group_members (id, group_id, user_id, display_name, email)
        values ('m_' || gen_random_uuid(), inv.group_id, auth.uid(),
                coalesce((select nullif(display_name, '') from profiles where id = auth.uid()), 'Member'), me_email)
        returning id into mid;
    end if;
  end if;
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), inv.group_id, mid, 'sys',
            jsonb_build_object('text', jsonb_build_object('vi', 'Đã nhận lời mời và tham gia nhóm', 'en', 'Accepted the invite and joined')));
  return inv.group_id;
end $$;

create or replace function public.revoke_invite(invite_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update group_invites set status = 'revoked', responded_at = now()
    where id = invite_id and status = 'pending' and public.is_group_admin(group_id);
  if not found then raise exception 'not allowed'; end if;
end $$;

-- Invite links are admin-only now
create or replace function public.group_invite_code(gid text)
returns text language sql stable security definer set search_path = public as $$
  select invite_code from groups where id = gid and public.is_group_admin(gid);
$$;

create or replace function public.join_group(code text, claim_member_id text default null, new_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare g groups; mid text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into g from groups where invite_code = code and kind = 'group';
  if not found then raise exception 'invalid invite code'; end if;
  select id into mid from group_members where group_id = g.id and user_id = auth.uid();
  if mid is not null then update group_members set status = 'active' where id = mid; return g.id; end if;
  if claim_member_id is not null then
    update group_members set user_id = auth.uid(), invited = false, status = 'active'
      where id = claim_member_id and group_id = g.id and user_id is null returning id into mid;
    if mid is null then raise exception 'member already claimed'; end if;
  else
    insert into group_members (id, group_id, user_id, display_name)
      values ('m_' || gen_random_uuid(), g.id, auth.uid(),
              coalesce(nullif(trim(new_name), ''), (select nullif(display_name, '') from profiles where id = auth.uid()), 'Member'))
      returning id into mid;
  end if;
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), g.id, mid, 'sys',
            jsonb_build_object('text', jsonb_build_object('vi', 'Một thành viên đã tham gia nhóm', 'en', 'A member joined the group')));
  return g.id;
end $$;

-- ---------------------------------------------------------------------------
-- Admin tools: roles, removing members, leaving
-- ---------------------------------------------------------------------------
create or replace function public.set_member_role(mid text, new_role text)
returns void language plpgsql security definer set search_path = public as $$
declare m group_members;
begin
  select * into m from group_members where id = mid;
  if not found or not public.is_group_admin(m.group_id) then raise exception 'not allowed'; end if;
  if new_role not in ('admin', 'member') or m.user_id is null or m.status <> 'active' then raise exception 'invalid'; end if;
  if new_role = 'member' and m.role = 'admin'
     and (select count(*) from group_members where group_id = m.group_id and role = 'admin' and status = 'active') <= 1 then
    raise exception 'last admin';
  end if;
  update group_members set role = new_role where id = mid;
end $$;

-- Admins remove anyone; any member can remove themself (leave). Balances stay in the history.
create or replace function public.remove_member(mid text)
returns void language plpgsql security definer set search_path = public as $$
declare m group_members; self boolean; others int;
begin
  select * into m from group_members where id = mid and status = 'active';
  if not found then raise exception 'not found'; end if;
  self := m.user_id = auth.uid();
  if not self and not public.is_group_admin(m.group_id) then raise exception 'not allowed'; end if;
  if m.role = 'admin' and (select count(*) from group_members where group_id = m.group_id and role = 'admin' and status = 'active') <= 1 then
    select count(*) into others from group_members where group_id = m.group_id and status = 'active' and user_id is not null and id <> mid;
    if others > 0 then raise exception 'last admin'; end if;
  end if;
  update group_members set status = case when self then 'left' else 'removed' end, role = 'member' where id = mid;
  update group_invites set status = 'revoked', responded_at = now() where member_id = mid and status = 'pending';
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), m.group_id, mid, 'sys', jsonb_build_object('text', case when self
      then jsonb_build_object('vi', m.display_name || ' đã rời nhóm', 'en', m.display_name || ' left the group')
      else jsonb_build_object('vi', m.display_name || ' đã bị xoá khỏi nhóm', 'en', m.display_name || ' was removed from the group') end));
end $$;

-- ---------------------------------------------------------------------------
-- Private 1:1 chat between two people (personal debts stay out of group balances)
-- ---------------------------------------------------------------------------
create or replace function public.open_direct(gid text, other_member text)
returns text language plpgsql security definer set search_path = public as $$
declare o group_members; me group_members; dg text; myname text;
begin
  select * into me from group_members where group_id = gid and user_id = auth.uid() and status = 'active';
  if not found then raise exception 'not a member'; end if;
  select * into o from group_members where id = other_member and group_id = gid and status = 'active';
  if not found or o.id = me.id then raise exception 'invalid member'; end if;
  if o.user_id is not null then
    select g.id into dg from groups g
      where g.kind = 'direct'
        and exists (select 1 from group_members a where a.group_id = g.id and a.user_id = auth.uid() and a.status = 'active')
        and exists (select 1 from group_members b where b.group_id = g.id and b.user_id = o.user_id and b.status = 'active')
      limit 1;
    if dg is not null then return dg; end if;
  end if;
  myname := coalesce(nullif(me.display_name, ''), 'Me');
  dg := 'g_' || gen_random_uuid();
  insert into groups (id, name, emoji, kind, created_by) values (dg, left(myname || ' & ' || o.display_name, 80), '🤝', 'direct', auth.uid());
  insert into group_members (id, group_id, user_id, display_name, email, role)
    values ('m_' || gen_random_uuid(), dg, auth.uid(), myname, lower(auth.jwt() ->> 'email'), 'admin');
  insert into group_members (id, group_id, user_id, display_name, email, role, invited)
    values ('m_' || gen_random_uuid(), dg, o.user_id, o.display_name, o.email, case when o.user_id is null then 'member' else 'admin' end, o.user_id is null);
  return dg;
end $$;

-- ---------------------------------------------------------------------------
-- Shelly cards: only the person who asked can change the card's status
-- ---------------------------------------------------------------------------
create or replace function public.set_shelly_card(mid text, patch jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  update group_messages set body = jsonb_set(body, '{card}', coalesce(body -> 'card', '{}'::jsonb) || patch)
    where id = mid and type = 'shelly' and author_id = public.my_member_id(group_id);
  if not found then raise exception 'not allowed'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Edit / delete a debt or split after confirmation.
-- Allowed: the author, a payer, an admin; in a 1:1 chat either person.
-- Editing resets everyone else's confirmation to pending.
-- ---------------------------------------------------------------------------
create or replace function public.can_change_expense(mid text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m group_messages; me text; g groups;
begin
  select * into m from group_messages where id = mid and type = 'expense' and deleted_at is null;
  if not found then return false; end if;
  me := public.my_member_id(m.group_id);
  if me is null then return false; end if;
  select * into g from groups where id = m.group_id;
  return g.kind = 'direct' or m.author_id = me or public.is_group_admin(m.group_id)
      or m.body ->> 'payer' = me or coalesce((m.body -> 'payers') ? me, false);
end $$;

create or replace function public.edit_expense(mid text, new_body jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare m group_messages; me text; total bigint; k text; v jsonb; s bigint := 0; p bigint := 0;
begin
  if not public.can_change_expense(mid) then raise exception 'not allowed'; end if;
  select * into m from group_messages where id = mid;
  me := public.my_member_id(m.group_id);
  total := (new_body ->> 'total')::bigint;
  if total is null or total <= 0 then raise exception 'invalid total'; end if;
  for k, v in select * from jsonb_each(coalesce(new_body -> 'shares', '{}'::jsonb)) loop
    if not exists (select 1 from group_members where id = k and group_id = m.group_id) then raise exception 'unknown member'; end if;
    s := s + (v #>> '{}')::bigint;
  end loop;
  if s <> total then raise exception 'shares must add up to the total'; end if;
  if new_body ? 'payers' then
    for k, v in select * from jsonb_each(new_body -> 'payers') loop
      if not exists (select 1 from group_members where id = k and group_id = m.group_id) then raise exception 'unknown member'; end if;
      p := p + (v #>> '{}')::bigint;
    end loop;
    if p <> total then raise exception 'payers must add up to the total'; end if;
  end if;
  if not exists (select 1 from group_members where id = new_body ->> 'payer' and group_id = m.group_id) then raise exception 'unknown payer'; end if;
  update group_messages set body = new_body, edited_at = now() where id = mid;
  delete from expense_confirmations where message_id = mid and not ((new_body -> 'shares') ? member_id);
  insert into expense_confirmations (message_id, member_id, status)
    select mid, k, 'pending' from jsonb_object_keys(new_body -> 'shares') as k
    where k <> (new_body ->> 'payer') and not coalesce((new_body -> 'payers') ? k, false)
    on conflict (message_id, member_id) do update set status = 'pending', updated_at = now();
  delete from expense_confirmations where message_id = mid and (member_id = (new_body ->> 'payer') or coalesce((new_body -> 'payers') ? member_id, false));
  update expense_confirmations set status = 'confirmed', updated_at = now() where message_id = mid and member_id = me;
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), m.group_id, me, 'sys', jsonb_build_object('text', jsonb_build_object(
      'vi', 'Đã sửa “' || coalesce(m.body ->> 'desc', '') || '”. Mọi người xác nhận lại nhé.',
      'en', 'Edited “' || coalesce(m.body ->> 'desc', '') || '”. Please confirm again.')));
end $$;

create or replace function public.delete_expense(mid text)
returns void language plpgsql security definer set search_path = public as $$
declare m group_messages;
begin
  if not public.can_change_expense(mid) then raise exception 'not allowed'; end if;
  select * into m from group_messages where id = mid;
  update group_messages set deleted_at = now() where id = mid;
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), m.group_id, public.my_member_id(m.group_id), 'sys', jsonb_build_object('text', jsonb_build_object(
      'vi', 'Đã xoá “' || coalesce(m.body ->> 'desc', '') || '”', 'en', 'Deleted “' || coalesce(m.body ->> 'desc', '') || '”')));
end $$;

-- ---------------------------------------------------------------------------
-- Function permissions: signed-in users only
-- ---------------------------------------------------------------------------
revoke execute on function public.my_pending_invites(), public.respond_invite(uuid, boolean), public.revoke_invite(uuid),
  public.set_member_role(text, text), public.remove_member(text), public.open_direct(text, text),
  public.set_shelly_card(text, jsonb), public.edit_expense(text, jsonb), public.delete_expense(text), public.can_change_expense(text)
  from public, anon;
grant execute on function public.my_pending_invites(), public.respond_invite(uuid, boolean), public.revoke_invite(uuid),
  public.set_member_role(text, text), public.remove_member(text), public.open_direct(text, text),
  public.set_shelly_card(text, jsonb), public.edit_expense(text, jsonb), public.delete_expense(text), public.can_change_expense(text)
  to authenticated;

alter publication supabase_realtime add table public.group_invites;
